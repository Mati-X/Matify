import type { LyricLine } from "@matify/types";
import { RotateCcw } from "lucide-react";
import { formatLrcTimestamp } from "../../utils/lyricsCodec.ts";
import { advanceWordCursor, retreatWordCursor, type WordCursor } from "./composerUtils.ts";

interface TapSyncTabProps {
    lines: LyricLine[];
    selectedWord: WordCursor | null;
    accentHex: string;
    onSelectWord: (cursor: WordCursor | null) => void;
    onSeek: (sec: number) => void;
    onStampWord: () => void;
}

export function TapSyncTab({
    lines,
    selectedWord,
    accentHex,
    onSelectWord,
    onSeek,
    onStampWord,
}: TapSyncTabProps) {
    return (
        <div className="flex flex-1 flex-col items-center justify-between px-8 py-10 bg-[#09090b]">
            <div className="flex items-center gap-6 font-mono text-[11px] text-zinc-500">
                <span>
                    <kbd className="rounded border border-zinc-800 bg-[#0c0c0e] px-1.5 py-0.5 text-zinc-300">
                        Space
                    </kbd>{" "}
                    Play/Pause
                </span>
                <span>
                    <kbd className="rounded border border-zinc-800 bg-[#0c0c0e] px-1.5 py-0.5 text-zinc-300">
                        Enter
                    </kbd>{" "}
                    Stamp Word
                </span>
                <span>
                    <kbd className="rounded border border-zinc-800 bg-[#0c0c0e] px-1.5 py-0.5 text-zinc-300">
                        Backspace
                    </kbd>{" "}
                    Step Back
                </span>
            </div>

            {selectedWord && lines[selectedWord.lineIdx] ? (
                <div className="w-full max-w-4xl space-y-6 text-center">
                    <p className="h-6 text-base text-zinc-600 truncate">
                        {selectedWord.lineIdx > 0 ? lines[selectedWord.lineIdx - 1].text : ""}
                    </p>

                    <div className="rounded-xl border border-zinc-800 bg-[#0c0c0e] px-10 py-12">
                        <div className="mb-4 font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                            Line {(selectedWord.lineIdx + 1).toString().padStart(2, "0")} /{" "}
                            {lines.length.toString().padStart(2, "0")}
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                            {(lines[selectedWord.lineIdx].words ?? []).map((w, wIdx) => {
                                const isDone = wIdx < selectedWord.wordIdx;
                                const isTarget = wIdx === selectedWord.wordIdx;
                                return (
                                    <button
                                        key={wIdx}
                                        type="button"
                                        onClick={() =>
                                            onSelectWord({
                                                lineIdx: selectedWord.lineIdx,
                                                wordIdx: wIdx,
                                            })
                                        }
                                        style={
                                            isTarget
                                                ? {
                                                      borderColor: accentHex,
                                                      backgroundColor: `${accentHex}1f`,
                                                  }
                                                : undefined
                                        }
                                        className={`flex flex-col items-center rounded-lg border px-4 py-2 transition-transform cursor-pointer ${
                                            isTarget
                                                ? "scale-105 text-white"
                                                : isDone
                                                  ? "border-zinc-800 bg-zinc-900/60 text-zinc-300"
                                                  : "border-zinc-800/60 bg-[#09090b] text-zinc-500 hover:text-zinc-300"
                                        }`}
                                    >
                                        <span className="text-2xl font-semibold tracking-tight">
                                            {w.text}
                                        </span>
                                        <span className="mt-0.5 font-mono text-[10px] tabular-nums text-zinc-500">
                                            {formatLrcTimestamp(w.start)}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <p className="h-6 text-base text-zinc-500 truncate">
                        {selectedWord.lineIdx + 1 < lines.length
                            ? lines[selectedWord.lineIdx + 1].text
                            : ""}
                    </p>
                </div>
            ) : (
                <div className="text-center space-y-3">
                    <p className="text-sm font-medium text-zinc-200">End of cue sheet reached.</p>
                    <p className="text-xs text-zinc-500">
                        Switch to Timeline to refine durations or click Restart below.
                    </p>
                </div>
            )}

            <div className="flex items-center gap-2.5">
                <button
                    type="button"
                    onClick={() => {
                        const first = advanceWordCursor(lines, -1, 0);
                        if (first) {
                            onSelectWord(first);
                            onSeek(0);
                        }
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-800 bg-[#0c0c0e] px-4 text-xs font-medium text-zinc-300 hover:bg-zinc-900 cursor-pointer"
                >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restart Track
                </button>
                <button
                    type="button"
                    disabled={!selectedWord}
                    onClick={() => {
                        if (!selectedWord) return;
                        const prev = retreatWordCursor(
                            lines,
                            selectedWord.lineIdx,
                            selectedWord.wordIdx
                        );
                        if (prev) onSelectWord(prev);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-800 bg-[#0c0c0e] px-4 text-xs font-medium text-zinc-300 hover:bg-zinc-900 disabled:opacity-40 cursor-pointer"
                >
                    Step Back
                </button>
                <button
                    type="button"
                    disabled={!selectedWord}
                    onClick={onStampWord}
                    className="inline-flex h-9 items-center gap-2 rounded-md bg-zinc-100 px-6 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40 cursor-pointer"
                >
                    Stamp Word (Enter)
                </button>
            </div>
        </div>
    );
}
