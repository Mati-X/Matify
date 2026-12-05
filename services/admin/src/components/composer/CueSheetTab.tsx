import type { ReactNode } from "react";
import type { LyricLine, LyricWord } from "@matify/types";
import { formatLrcTimestamp } from "../../utils/lyricsCodec.ts";
import { resolveSingerHex, type WordCursor } from "./composerUtils.ts";
import { TokenInspector } from "./TokenInspector.tsx";

interface CueSheetTabProps {
    lines: LyricLine[];
    activeLineIndex: number;
    currentTime: number;
    selectedWord: WordCursor | null;
    selectedWordObj: LyricWord | null;
    singerNumbers: number[];
    singerColors: Record<number, string>;
    defaultColors: string[];
    accentHex: string;
    onSelectWord: (cursor: WordCursor) => void;
    onSeek: (sec: number) => void;
    onSetSinger: (lineIdx: number, singer?: number, isGroup?: boolean) => void;
    onNudgeWord: (lineIdx: number, wordIdx: number, deltaSec: number) => void;
    onUpdateWordTiming: (
        lineIdx: number,
        wordIdx: number,
        nextStart: number,
        nextEnd: number
    ) => void;
    colorPickerSlot: ReactNode;
}

export function CueSheetTab({
    lines,
    activeLineIndex,
    currentTime,
    selectedWord,
    selectedWordObj,
    singerNumbers,
    singerColors,
    defaultColors,
    accentHex,
    onSelectWord,
    onSeek,
    onSetSinger,
    onNudgeWord,
    onUpdateWordTiming,
    colorPickerSlot,
}: CueSheetTabProps) {
    return (
        <>
            <div className="studio-scroll flex-1 overflow-y-auto divide-y divide-zinc-800/60">
                {lines.length === 0 ? (
                    <div className="py-24 text-center text-xs text-zinc-500">
                        No synced lines found. Paste base LRC timestamps in Tracks Studio first.
                    </div>
                ) : (
                    lines.map((line, lineIdx) => {
                        const isLineActive = lineIdx === activeLineIndex;
                        const voiceColor = resolveSingerHex(
                            singerColors,
                            defaultColors,
                            line.singer,
                            line.isGroup
                        );

                        return (
                            <div
                                key={`${line.time}-${lineIdx}`}
                                className={`grid grid-cols-[52px_92px_auto_1fr] items-start gap-3 px-4 py-2.5 transition-colors ${
                                    isLineActive ? "bg-zinc-900/70" : "hover:bg-zinc-950"
                                }`}
                            >
                                <div className="flex items-center gap-1.5 pt-1">
                                    <span
                                        className="h-1.5 w-1.5 rounded-full"
                                        style={{
                                            backgroundColor: isLineActive
                                                ? accentHex
                                                : "transparent",
                                        }}
                                    />
                                    <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                                        {(lineIdx + 1).toString().padStart(2, "0")}
                                    </span>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => onSeek(line.time)}
                                    title="Jump to line start"
                                    className="mt-0.5 inline-flex items-center justify-center rounded border border-zinc-800 bg-[#0c0c0e] px-2 py-1 font-mono text-[11px] tabular-nums text-zinc-300 hover:border-zinc-600 hover:text-white cursor-pointer"
                                >
                                    {formatLrcTimestamp(line.time)}
                                </button>

                                <div className="mt-0.5 inline-flex flex-wrap items-center rounded border border-zinc-800/90 bg-[#0c0c0e] p-0.5 w-fit">
                                    <button
                                        type="button"
                                        onClick={() => onSetSinger(lineIdx, undefined, false)}
                                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] cursor-pointer ${
                                            line.singer === undefined && !line.isGroup
                                                ? "bg-zinc-800 text-zinc-100"
                                                : "text-zinc-500 hover:text-zinc-300"
                                        }`}
                                    >
                                        —
                                    </button>
                                    {singerNumbers.map((num) => {
                                        const selected = line.singer === num && !line.isGroup;
                                        return (
                                            <button
                                                key={num}
                                                type="button"
                                                onClick={() => onSetSinger(lineIdx, num, false)}
                                                className={`rounded px-1.5 py-0.5 font-mono text-[10px] cursor-pointer ${
                                                    selected
                                                        ? "bg-zinc-800 font-semibold"
                                                        : "text-zinc-500 hover:text-zinc-300"
                                                }`}
                                                style={
                                                    selected
                                                        ? {
                                                              color: resolveSingerHex(
                                                                  singerColors,
                                                                  defaultColors,
                                                                  num
                                                              ),
                                                          }
                                                        : undefined
                                                }
                                            >
                                                V{num}
                                            </button>
                                        );
                                    })}
                                    <button
                                        type="button"
                                        onClick={() => onSetSinger(lineIdx, undefined, true)}
                                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] cursor-pointer ${
                                            line.isGroup
                                                ? "bg-zinc-200 text-zinc-950 font-semibold"
                                                : "text-zinc-500 hover:text-zinc-300"
                                        }`}
                                    >
                                        ALL
                                    </button>
                                </div>

                                {line.words && line.words.length > 0 ? (
                                    <div className="flex flex-wrap gap-1.5">
                                        {line.words.map((word, wordIdx) => {
                                            const isWordActive =
                                                currentTime >= word.start && currentTime < word.end;
                                            const isSelected =
                                                selectedWord?.lineIdx === lineIdx &&
                                                selectedWord?.wordIdx === wordIdx;

                                            return (
                                                <button
                                                    key={`${word.start}-${wordIdx}`}
                                                    type="button"
                                                    onClick={() => {
                                                        onSelectWord({ lineIdx, wordIdx });
                                                        onSeek(word.start);
                                                    }}
                                                    style={
                                                        isSelected || isWordActive
                                                            ? { borderColor: voiceColor }
                                                            : undefined
                                                    }
                                                    className={`group flex flex-col items-start rounded border px-2 py-1 text-left transition-colors cursor-pointer ${
                                                        isSelected
                                                            ? "bg-zinc-800/90 text-white"
                                                            : isWordActive
                                                              ? "bg-zinc-800/60 text-zinc-100"
                                                              : word.isBackground
                                                                ? "border-zinc-800/60 bg-[#0c0c0e]/60 text-zinc-400 italic"
                                                                : "border-zinc-800/80 bg-[#0c0c0e] text-zinc-200 hover:border-zinc-700"
                                                    }`}
                                                >
                                                    <span className="flex items-center gap-1 text-xs font-medium">
                                                        <span>{word.text}</span>
                                                        {word.isBackground && (
                                                            <span className="rounded bg-zinc-800 px-1 font-mono text-[8px] not-italic uppercase text-zinc-400">
                                                                BG
                                                            </span>
                                                        )}
                                                    </span>
                                                    <span className="font-mono text-[9px] tabular-nums text-zinc-500">
                                                        {word.start.toFixed(2)}–
                                                        {word.end.toFixed(2)}s
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <p className="pt-1 text-xs text-zinc-300 select-text">
                                        {line.text}
                                    </p>
                                )}
                            </div>
                        );
                    })
                )}
            </div>

            <TokenInspector
                lines={lines}
                currentTime={currentTime}
                selectedWord={selectedWord}
                selectedWordObj={selectedWordObj}
                onSelectWord={onSelectWord}
                onSeek={onSeek}
                onNudgeWord={onNudgeWord}
                onUpdateWordTiming={onUpdateWordTiming}
                colorPickerSlot={colorPickerSlot}
            />
        </>
    );
}
