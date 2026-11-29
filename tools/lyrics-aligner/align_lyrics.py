import argparse
import os
import re
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

import ctc_forced_aligner as ctc
import numpy as np
import psycopg
import stable_whisper
import torch
from dotenv import load_dotenv
from minio import Minio
from whisper.audio import SAMPLE_RATE, load_audio, log_mel_spectrogram, pad_or_trim

LINE_REGEX = re.compile(r"^\[(\d{1,3}):(\d{2}(?:\.\d+)?)\]\s*(.*)$")
SINGER_PREFIX_REGEX = re.compile(r"^v([12]):\s*(.*)$", re.IGNORECASE)
WORD_TAG_REGEX = re.compile(r"<\d{1,3}:\d{2}(?:\.\d+)?>")
INSTRUMENTAL_TOKENS = {"", "···", "♪", "..."}
WHISPER_TO_ISO3 = {
    "pl": "pol",
    "en": "eng",
    "de": "deu",
    "fr": "fra",
    "es": "spa",
    "it": "ita",
    "pt": "por",
    "ru": "rus",
    "uk": "ukr",
    "ja": "jpn",
    "ko": "kor",
}


@dataclass
class ParsedLine:
    time: float
    text: str
    singer: int | None = None


@dataclass
class WordTiming:
    start: float
    end: float
    text: str


def format_ts(seconds: float) -> str:
    seconds = max(0.0, seconds)
    mins = int(seconds // 60)
    secs = seconds - mins * 60
    return f"{mins:02d}:{secs:05.2f}"


def parse_plain_lrc(lrc_text: str) -> list[ParsedLine]:
    lines: list[ParsedLine] = []
    for raw in lrc_text.splitlines():
        match = LINE_REGEX.match(raw)
        if not match:
            continue
        mins, secs, text = match.groups()
        t = int(mins) * 60 + float(secs)
        singer: int | None = None
        singer_match = SINGER_PREFIX_REGEX.match(text)
        if singer_match:
            singer = int(singer_match.group(1))
            text = singer_match.group(2)
        clean = WORD_TAG_REGEX.sub("", text).strip()
        lines.append(ParsedLine(time=t, text=clean, singer=singer))
    return lines


def detect_track_language(model, audio: np.ndarray, first_lyric_time: float) -> str:
    start_sample = max(0, int(first_lyric_time * SAMPLE_RATE))
    segment = audio[start_sample : start_sample + 30 * SAMPLE_RATE]
    if len(segment) < SAMPLE_RATE:
        segment = audio[: 30 * SAMPLE_RATE]
    mel = log_mel_spectrogram(pad_or_trim(segment), n_mels=model.dims.n_mels).to(model.device)
    _, probs = model.detect_language(mel)
    return max(probs, key=probs.get)


def separate_vocals(local_audio: Path, tmp_dir: str, demucs_model: str = "htdemucs_ft") -> Path:
    cmd = [
        sys.executable,
        "-m",
        "demucs",
        "--two-stems=vocals",
        "-n",
        demucs_model,
        "-d",
        "cuda" if torch.cuda.is_available() else "cpu",
        "-o",
        tmp_dir,
        str(local_audio),
    ]
    subprocess.run(cmd, check=True)
    return next(Path(tmp_dir).rglob("vocals.wav"))


def align_line_with_ctc(
    ctc_aligner: ctc.AlignmentSingleton,
    line_emissions: np.ndarray,
    stride: int,
    align_text: str,
    slice_start: float,
    iso3_lang: str,
) -> list[WordTiming]:
    tokens_starred, text_starred = ctc.preprocess_text(
        align_text,
        romanize=True,
        language=iso3_lang,
        split_size="word",
    )
    segments, scores, blank_token = ctc.get_alignments(
        line_emissions,
        tokens_starred,
        ctc_aligner.alignment_tokenizer,
    )
    spans = ctc.get_spans(tokens_starred, segments, blank_token)
    results = ctc.postprocess_results(text_starred, spans, stride, scores)

    words: list[WordTiming] = []
    prev_start = slice_start
    for item in results:
        text = str(item["text"]).strip()
        if not text:
            continue
        w_start = max(prev_start, slice_start + float(item["start"]))
        w_end = max(w_start + 0.05, slice_start + float(item["end"]))
        prev_start = w_start
        words.append(WordTiming(start=w_start, end=w_end, text=text))
    return words


def spread_tied_words(words: list[WordTiming], line_end_limit: float) -> list[WordTiming]:
    """Spread consecutive words that share an identical start timestamp proportionally."""
    n = len(words)
    i = 0
    while i < n:
        j = i + 1
        while j < n and abs(words[j].start - words[i].start) < 0.015:
            j += 1
        if j - i > 1:
            group_start = words[i].start
            if j < n:
                group_end = max(group_start, words[j].start)
            else:
                group_end = min(line_end_limit, max(w.end for w in words[i:j]))
            span = max(0.0, group_end - group_start)
            if span > 0:
                total_chars = sum(max(1, len(w.text)) for w in words[i:j])
                cursor = group_start
                for k in range(i, j):
                    share = span * (max(1, len(words[k].text)) / total_chars)
                    words[k].start = cursor
                    words[k].end = cursor + share
                    cursor += share
        i = j
    return words


def distribute_proportionally(tokens: list[str], start: float, end: float) -> list[WordTiming]:
    """Fallback: distribute word timings evenly by character length within [start, end]."""
    span = max(0.25, end - start)
    total_chars = sum(max(1, len(t)) for t in tokens)
    result: list[WordTiming] = []
    cursor = start
    for t in tokens:
        share = span * (max(1, len(t)) / total_chars)
        result.append(WordTiming(start=cursor, end=cursor + share, text=t))
        cursor += share
    return result


def repair_collapsed_alignment(
    words: list[WordTiming],
    line_start: float,
    next_time: float,
) -> list[WordTiming]:
    """Detect failed DTW alignments where trailing words get dumped at slice_end past next_time."""
    if len(words) <= 1 or next_time <= line_start + 0.2:
        return words

    # Check if any word starts past next_time (sign of failed alignment dumping words at slice_end)
    dumped_past_next = any(w.start >= next_time - 0.02 for w in words)
    if not dumped_past_next:
        return words

    # Keep any leading words that were well-aligned before the collapse, or redistribute the line
    line_span = min(next_time - line_start, max(1.2, sum(len(w.text) for w in words) * 0.09))
    target_end = min(next_time - 0.05, line_start + line_span)
    if target_end <= line_start + 0.2:
        target_end = next_time
    return distribute_proportionally([w.text for w in words], line_start, target_end)


def align_track_lyrics(
    model,
    audio_path: Path,
    lrc_text: str,
    language: str | None = None,
    ctc_aligner: ctc.AlignmentSingleton | None = None,
) -> str:
    parsed = parse_plain_lrc(lrc_text)
    if not parsed:
        return lrc_text

    audio = load_audio(str(audio_path))
    total_dur = len(audio) / SAMPLE_RATE

    if not language:
        first_lyric = next((l.time for l in parsed if l.text not in INSTRUMENTAL_TOKENS), 0.0)
        language = detect_track_language(model, audio, first_lyric)
        print(f"  Detected language: {language}")

    iso3_lang = WHISPER_TO_ISO3.get(language, "eng")
    full_emissions = None
    stride = 20
    if ctc_aligner is not None:
        print("  Generating CTC phoneme emissions...")
        full_emissions, stride = ctc.generate_emissions(ctc_aligner.alignment_model, audio)

    out_lines: list[str] = []
    prev_line_time = 0.0

    for i, line in enumerate(parsed):
        if line.text in INSTRUMENTAL_TOKENS:
            t = max(prev_line_time, line.time)
            prev_line_time = t
            out_lines.append(f"[{format_ts(t)}] {line.text}")
            continue

        next_time = parsed[i + 1].time if i + 1 < len(parsed) else total_dur
        pad = 0.6
        slice_start = max(prev_line_time, line.time - pad)
        slice_end = min(total_dur, max(line.time + 0.5, next_time + pad))
        chunk = audio[int(slice_start * SAMPLE_RATE) : int(slice_end * SAMPLE_RATE)]

        if len(chunk) < int(0.1 * SAMPLE_RATE):
            t = max(prev_line_time, line.time)
            prev_line_time = t
            prefix = f"v{line.singer}: " if line.singer in (1, 2) else ""
            out_lines.append(f"[{format_ts(t)}] {prefix}{line.text}")
            continue

        align_text = re.sub(r"(?<=\w)-(?=\w)", "- ", line.text)
        expected_tokens = align_text.split()
        words: list[WordTiming] = []

        # Primary: phoneme-level CTC forced alignment
        if ctc_aligner is not None and full_emissions is not None:
            try:
                f_start = max(0, int(slice_start * 1000 / stride))
                f_end = min(len(full_emissions), int(slice_end * 1000 / stride))
                if f_end > f_start + 2:
                    ctc_words = align_line_with_ctc(
                        ctc_aligner,
                        full_emissions[f_start:f_end],
                        stride,
                        align_text,
                        slice_start,
                        iso3_lang,
                    )
                    if len(ctc_words) == len(expected_tokens):
                        words = ctc_words
            except Exception as exc:
                print(f"  [warn] Line {i} CTC failed ({exc}), falling back to Whisper")

        # Fallback: Whisper large-v3-turbo alignment
        if not words:
            try:
                result = model.align(
                    chunk,
                    align_text,
                    language=language,
                    fast_mode=True,
                    vad=False,
                    verbose=None,
                )
                aligned_words = result.all_words()
            except Exception as exc:
                print(f"  [warn] Line {i} Whisper align failed ({exc}), keeping plain LRC")
                aligned_words = []

            prev_start = slice_start
            for w in aligned_words:
                text = w.word.strip()
                if not text:
                    continue
                w_start = max(prev_start, slice_start + float(w.start))
                w_end = max(w_start + 0.05, slice_start + float(w.end))
                prev_start = w_start
                words.append(WordTiming(start=w_start, end=w_end, text=text))

        if not words:
            t = max(prev_line_time, line.time)
            prev_line_time = t
            prefix = f"v{line.singer}: " if line.singer in (1, 2) else ""
            out_lines.append(f"[{format_ts(t)}] {prefix}{line.text}")
            continue

        effective_end = min(slice_end, next_time + 0.15) if next_time > line.time else slice_end
        if len(words) != len(expected_tokens):
            fallback_start = max(prev_line_time, line.time)
            fallback_end = min(effective_end, max(fallback_start + 0.8, next_time - 0.05)) if next_time > fallback_start else slice_end
            words = distribute_proportionally(expected_tokens, fallback_start, fallback_end)
        else:
            words = repair_collapsed_alignment(words, max(prev_line_time, words[0].start), next_time)
            words = spread_tied_words(words, effective_end)
        actual_line_time = max(prev_line_time, words[0].start)
        prev_line_time = actual_line_time

        last_end = min(effective_end, max(words[-1].start + 0.08, words[-1].end))
        formatted = ""
        for idx, w in enumerate(words):
            token = f"<{format_ts(w.start)}>{w.text}"
            if idx == 0:
                formatted = token
            elif words[idx - 1].text.endswith("-"):
                formatted += token
            else:
                formatted += f" {token}"
        formatted += f" <{format_ts(last_end)}>"

        prefix = f"v{line.singer}: " if line.singer in (1, 2) else ""
        out_lines.append(f"[{format_ts(actual_line_time)}] {prefix}{formatted}")

    return "\n".join(out_lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Bake Enhanced LRC word timestamps via Demucs + stable-ts")
    parser.add_argument("--limit", type=int, default=5, help="Max tracks to process")
    parser.add_argument("--track-id", type=str, default=None, help="Specific track UUID")
    parser.add_argument("--model", type=str, default="large-v3-turbo", help="Whisper model size (small, medium, large-v3-turbo)")
    parser.add_argument("--demucs-model", type=str, default="htdemucs_ft", help="Demucs model (htdemucs, htdemucs_ft)")
    parser.add_argument("--aligner", type=str, default="ctc", choices=["ctc", "whisper"], help="Primary word aligner")
    parser.add_argument("--language", type=str, default=None, help="Force language code (e.g. pl, en)")
    parser.add_argument("--force", action="store_true", help="Re-align tracks that already have word tags")
    parser.add_argument("--dry-run", action="store_true", help="Preview output without updating database")
    parser.add_argument("--no-demucs", action="store_true", help="Skip Demucs vocal separation")
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parents[2]
    load_dotenv(repo_root / ".env")

    minio_client = Minio(
        endpoint=f"localhost:{os.environ.get('MINIO_API_PORT', '9000')}",
        access_key=os.environ["MINIO_ROOT_USER"],
        secret_key=os.environ["MINIO_ROOT_PASSWORD"],
        secure=False,
    )

    db_url = (
        f"postgresql://{os.environ['POSTGRES_USER']}:{os.environ['POSTGRES_PASSWORD']}"
        f"@localhost:{os.environ.get('POSTGRES_PORT', '5433')}/{os.environ['POSTGRES_DB']}"
    )

    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"Loading stable-whisper '{args.model}' on {device}...")
    model = stable_whisper.load_model(args.model, device=device)
    ctc_aligner = None
    if args.aligner == "ctc":
        print("Loading ctc-forced-aligner (MMS-300M)...")
        ctc_aligner = ctc.AlignmentSingleton()

    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            if args.track_id:
                cur.execute(
                    """
                    SELECT id, title, artist, raw_s3_key, synced_lyrics
                    FROM tracks
                    WHERE id = %s AND synced_lyrics IS NOT NULL AND raw_s3_key IS NOT NULL
                    """,
                    (args.track_id,),
                )
            elif args.force:
                cur.execute(
                    """
                    SELECT id, title, artist, raw_s3_key, synced_lyrics
                    FROM tracks
                    WHERE synced_lyrics IS NOT NULL AND raw_s3_key IS NOT NULL
                    ORDER BY created_at ASC
                    LIMIT %s
                    """,
                    (args.limit,),
                )
            else:
                cur.execute(
                    """
                    SELECT id, title, artist, raw_s3_key, synced_lyrics
                    FROM tracks
                    WHERE synced_lyrics IS NOT NULL
                      AND raw_s3_key IS NOT NULL
                      AND synced_lyrics !~ '<[0-9]{1,3}:[0-9]{2}'
                    ORDER BY created_at ASC
                    LIMIT %s
                    """,
                    (args.limit,),
                )
            rows = cur.fetchall()

        if not rows:
            print("No matching tracks found.")
            return

        print(f"Found {len(rows)} track(s) to align.")

        for track_id, title, artist, raw_s3_key, synced_lyrics in rows:
            print(f"\nProcessing: {artist or 'Unknown'} - {title} ({track_id})")
            with tempfile.TemporaryDirectory() as tmp_dir:
                suffix = Path(raw_s3_key).suffix or ".mp3"
                local_audio = Path(tmp_dir) / f"input{suffix}"
                minio_client.fget_object("tracks", raw_s3_key, str(local_audio))

                if args.no_demucs:
                    target_audio = local_audio
                else:
                    print(f"  Separating vocals with Demucs ({args.demucs_model})...")
                    target_audio = separate_vocals(local_audio, tmp_dir, args.demucs_model)

                enhanced_lrc = align_track_lyrics(
                    model,
                    target_audio,
                    synced_lyrics,
                    language=args.language,
                    ctc_aligner=ctc_aligner,
                )

            print("Preview (first 6 lines):")
            print("\n".join(enhanced_lrc.splitlines()[:6]))

            if not args.dry_run:
                with conn.cursor() as cur:
                    cur.execute(
                        "UPDATE tracks SET synced_lyrics = %s WHERE id = %s",
                        (enhanced_lrc, track_id),
                    )
                conn.commit()
                print("Saved Enhanced LRC to database.")
            else:
                print("[dry-run] Skipped database update.")


if __name__ == "__main__":
    main()
