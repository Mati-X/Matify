import os
import tempfile
from pathlib import Path

import ctc_forced_aligner as ctc
import psycopg
import stable_whisper
import torch
from dotenv import load_dotenv
from minio import Minio

import align_lyrics


class LazyAlignerModels:
    """Lazy-loads Whisper and MMS-300M once on first job and reuses them across tracks."""

    def __init__(self, whisper_model: str = "large-v3-turbo"):
        self.whisper_model_name = whisper_model
        self.model = None
        self.ctc_aligner = None

    def ensure_loaded(self) -> tuple:
        if self.model is None:
            device = "cuda" if torch.cuda.is_available() else "cpu"
            print(f"[LyricsDaemon] Loading stable-whisper '{self.whisper_model_name}' on {device}...")
            self.model = stable_whisper.load_model(self.whisper_model_name, device=device)
        if self.ctc_aligner is None:
            print("[LyricsDaemon] Loading ctc-forced-aligner (MMS-300M)...")
            self.ctc_aligner = ctc.AlignmentSingleton()
        return self.model, self.ctc_aligner


def align_pending_tracks(
    db_url: str,
    minio_client: Minio,
    models: LazyAlignerModels,
    demucs_model: str = "htdemucs_ft",
) -> None:
    """Aligns all tracks that have plain LRC but no Enhanced LRC word tags yet."""
    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, title, artist, raw_s3_key, synced_lyrics
                FROM tracks
                WHERE synced_lyrics IS NOT NULL
                  AND raw_s3_key IS NOT NULL
                  AND synced_lyrics !~ '<[0-9]{1,3}:[0-9]{2}'
                ORDER BY created_at ASC
                """
            )
            rows = cur.fetchall()

        if not rows:
            return

        model, ctc_aligner = models.ensure_loaded()
        for track_id, title, artist, raw_s3_key, synced_lyrics in rows:
            print(f"[LyricsDaemon] Aligning: {artist or 'Unknown'} - {title} ({track_id})")
            try:
                with tempfile.TemporaryDirectory() as tmp_dir:
                    suffix = Path(raw_s3_key).suffix or ".mp3"
                    local_audio = Path(tmp_dir) / f"input{suffix}"
                    minio_client.fget_object("tracks", raw_s3_key, str(local_audio))
                    vocals = align_lyrics.separate_vocals(local_audio, tmp_dir, demucs_model)
                    enhanced_lrc = align_lyrics.align_track_lyrics(
                        model,
                        vocals,
                        synced_lyrics,
                        ctc_aligner=ctc_aligner,
                    )

                with conn.cursor() as cur:
                    cur.execute(
                        "UPDATE tracks SET synced_lyrics = %s WHERE id = %s",
                        (enhanced_lrc, track_id),
                    )
                conn.commit()
                print(f"[LyricsDaemon] Saved Enhanced LRC for {track_id}")
            except Exception as exc:
                conn.rollback()
                print(f"[LyricsDaemon] Error aligning {track_id}: {exc}")


def main() -> None:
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
    models = LazyAlignerModels()

    print("[LyricsDaemon] Checking for any unaligned tracks on startup...")
    align_pending_tracks(db_url, minio_client, models)

    print("[LyricsDaemon] Listening on Postgres channel 'lyrics_align'...")
    with psycopg.connect(db_url, autocommit=True) as listen_conn:
        listen_conn.execute("LISTEN lyrics_align")
        for notify in listen_conn.notifies():
            print(f"[LyricsDaemon] Received notification for track {notify.payload}")
            align_pending_tracks(db_url, minio_client, models)


if __name__ == "__main__":
    main()
