import type { ReactNode } from "react";
import type { LyricLine, LyricWord } from "@matify/types";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatLrcTimestamp } from "../../utils/lyricsCodec.ts";
import { advanceWordCursor, retreatWordCursor, type WordCursor } from "./composerUtils.ts";

interface TokenInspectorProps {
    lines: LyricLine[];
    currentTime: number;
    selectedWord: WordCursor | null;
    selectedWordObj: LyricWord | null;
    onSelectWord: (cursor: WordCursor) => void;
    onSeek: (sec: number) => void;
    onNudgeWord: (lineIdx: number, wordIdx: number, deltaSec: number) => void;
    onUpdateWordTiming: (
        lineIdx: number,
        wordIdx: number,
        nextStart: number,
        nextEnd: number
    ) => void;
    colorPickerSlot: ReactNode;
}

export function TokenInspector({
    lines,
    currentTime,
    selectedWord,
    selectedWordObj,
    onSelectWord,
    onSeek,
    onNudgeWord,
    onUpdateWordTiming,
    colorPickerSlot,
}: TokenInspectorProps) {
    return (
        <aside className="studio-scroll w-76 shrink-0 border-l border-zinc-800/80 bg-[#0c0c0e] p-4 flex flex-col justify-between gap-5 overflow-y-auto">
            <div className="space-y-5">
                {selectedWord && selectedWordObj ? (
                    <div className="space-y-4">
                        <div>
                            <div className="flex items-center justify-between">
                                <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                                    Token Inspector
                                </span>
                                <span className="font-mono text-[10px] text-zinc-500">
                                    L{selectedWord.lineIdx + 1} · W{selectedWord.wordIdx + 1}
                                </span>
                            </div>
                            <div className="mt-2 flex items-baseline justify-between gap-2 border-b border-zinc-800 pb-2.5">
                                <p className="truncate text-lg font-semibold text-zinc-100">
                                    {selectedWordObj.text}
                                </p>
                                {selectedWordObj.isBackground && (
                                    <span className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-[9px] uppercase text-zinc-300">
                                        BG Vocal
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                            <div className="rounded border border-zinc-800 bg-[#09090b] p-2">
                                <span className="block font-mono text-[9px] uppercase text-zinc-500">
                                    In
                                </span>
                                <span className="font-mono text-xs tabular-nums text-zinc-200">
                                    {formatLrcTimestamp(selectedWordObj.start)}
                                </span>
                            </div>
                            <div className="rounded border border-zinc-800 bg-[#09090b] p-2">
                                <span className="block font-mono text-[9px] uppercase text-zinc-500">
                                    Out
                                </span>
                                <span className="font-mono text-xs tabular-nums text-zinc-200">
                                    {formatLrcTimestamp(selectedWordObj.end)}
                                </span>
                            </div>
                            <div className="rounded border border-zinc-800 bg-[#09090b] p-2">
                                <span className="block font-mono text-[9px] uppercase text-zinc-500">
                                    Dur
                                </span>
                                <span className="font-mono text-xs tabular-nums text-zinc-300">
                                    {Math.round(
                                        (selectedWordObj.end - selectedWordObj.start) * 1000
                                    )}
                                    ms
                                </span>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                Shift Token
                            </span>
                            <div className="grid grid-cols-4 gap-1">
                                {[-0.1, -0.02, 0.02, 0.1].map((d) => (
                                    <button
                                        key={d}
                                        type="button"
                                        onClick={() =>
                                            onNudgeWord(
                                                selectedWord.lineIdx,
                                                selectedWord.wordIdx,
                                                d
                                            )
                                        }
                                        className="rounded border border-zinc-800 bg-zinc-900 py-1.5 font-mono text-[11px] tabular-nums text-zinc-300 hover:bg-zinc-800 hover:text-white cursor-pointer"
                                    >
                                        {d > 0 ? `+${d * 1000}` : `${d * 1000}`}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                            <button
                                type="button"
                                onClick={() =>
                                    onUpdateWordTiming(
                                        selectedWord.lineIdx,
                                        selectedWord.wordIdx,
                                        currentTime,
                                        Math.max(currentTime + 0.1, selectedWordObj.end)
                                    )
                                }
                                className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-[11px] text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                            >
                                Set In [
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    onUpdateWordTiming(
                                        selectedWord.lineIdx,
                                        selectedWord.wordIdx,
                                        Math.min(selectedWordObj.start, currentTime - 0.04),
                                        currentTime
                                    )
                                }
                                className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-[11px] text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                            >
                                Set Out ]
                            </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => {
                                    const prev = retreatWordCursor(
                                        lines,
                                        selectedWord.lineIdx,
                                        selectedWord.wordIdx
                                    );
                                    if (prev) {
                                        onSelectWord(prev);
                                        const w = lines[prev.lineIdx]?.words?.[prev.wordIdx];
                                        if (w) onSeek(w.start);
                                    }
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-zinc-800 bg-zinc-900 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                            >
                                <ChevronLeft className="h-3.5 w-3.5" />
                                Prev
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const next = advanceWordCursor(
                                        lines,
                                        selectedWord.lineIdx,
                                        selectedWord.wordIdx
                                    );
                                    if (next) {
                                        onSelectWord(next);
                                        const w = lines[next.lineIdx]?.words?.[next.wordIdx];
                                        if (w) onSeek(w.start);
                                    }
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-zinc-800 bg-zinc-900 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                            >
                                Next
                                <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="py-6 text-center text-xs text-zinc-500">
                        Select any word token to inspect or trim its boundaries.
                    </div>
                )}

                <div className="border-t border-zinc-800/80 pt-4">{colorPickerSlot}</div>
            </div>

            <div className="border-t border-zinc-800/80 pt-3 space-y-1 font-mono text-[10px] text-zinc-500">
                <div className="flex justify-between">
                    <span>Play / Pause</span>
                    <span className="text-zinc-400">Space</span>
                </div>
                <div className="flex justify-between">
                    <span>Nudge Seek ±0.1s</span>
                    <span className="text-zinc-400">Shift + ←/→</span>
                </div>
                <div className="flex justify-between">
                    <span>Capture In / Out</span>
                    <span className="text-zinc-400">[ / ]</span>
                </div>
            </div>
        </aside>
    );
}
