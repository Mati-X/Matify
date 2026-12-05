import type { MutableRefObject, RefObject } from "react";
import type { LyricLine } from "@matify/types";
import { CustomSlider } from "@matify/media";
import {
    formatDurationShort,
    resolveSingerHex,
    type TimelineDragState,
    type WordCursor,
} from "./composerUtils.ts";

interface TimelineTabProps {
    lines: LyricLine[];
    activeLineIndex: number;
    currentTime: number;
    totalDurationSec: number;
    pxPerSec: number;
    onChangeZoom: (px: number) => void;
    followPlayhead: boolean;
    onToggleFollow: (follow: boolean) => void;
    selectedWord: WordCursor | null;
    onSelectWord: (cursor: WordCursor) => void;
    singerColors: Record<number, string>;
    defaultColors: string[];
    accentHex: string;
    onSeek: (sec: number) => void;
    timelineScrollRef: RefObject<HTMLDivElement | null>;
    dragStateRef: MutableRefObject<TimelineDragState | null>;
}

export function TimelineTab({
    lines,
    activeLineIndex,
    currentTime,
    totalDurationSec,
    pxPerSec,
    onChangeZoom,
    followPlayhead,
    onToggleFollow,
    selectedWord,
    onSelectWord,
    singerColors,
    defaultColors,
    accentHex,
    onSeek,
    timelineScrollRef,
    dragStateRef,
}: TimelineTabProps) {
    return (
        <div className="flex flex-1 flex-col overflow-hidden">
            <div className="h-9 shrink-0 flex items-center justify-between border-b border-zinc-800/80 bg-[#0c0c0e] px-4">
                <div className="flex items-center gap-4 text-[11px] text-zinc-400">
                    <span>Drag body to move · Drag left/right edges to trim</span>
                    <label className="inline-flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={followPlayhead}
                            onChange={(e) => onToggleFollow(e.target.checked)}
                            className="rounded border-zinc-700 bg-zinc-900"
                        />
                        Follow Playhead
                    </label>
                </div>
                <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] uppercase text-zinc-500">Zoom</span>
                    <CustomSlider
                        ariaLabel="Timeline zoom"
                        min={50}
                        max={280}
                        step={10}
                        value={pxPerSec}
                        onChange={onChangeZoom}
                        size="sm"
                        className="w-24"
                        ringClassName="ring-[#0c0c0e]"
                    />
                    <span className="w-14 text-right font-mono text-[11px] tabular-nums text-zinc-300">
                        {pxPerSec}px/s
                    </span>
                </div>
            </div>

            <div ref={timelineScrollRef} className="studio-scroll relative flex-1 overflow-auto bg-[#09090b]">
                <div
                    className="relative min-h-full"
                    style={{ width: `${Math.ceil(totalDurationSec * pxPerSec) + 120}px` }}
                >
                    <div
                        onPointerDown={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            onSeek((e.clientX - rect.left - 112) / pxPerSec);
                        }}
                        className="sticky top-0 z-20 flex h-7 cursor-pointer items-end border-b border-zinc-800 bg-[#0c0c0e]"
                    >
                        <div className="sticky left-0 z-30 h-full w-28 shrink-0 border-r border-zinc-800 bg-[#0c0c0e] px-2.5 flex items-center font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                            Track / Time
                        </div>
                        <div className="relative flex-1 h-full">
                            {Array.from({ length: Math.ceil(totalDurationSec) + 1 }, (_, sec) => (
                                <div
                                    key={sec}
                                    style={{ left: `${sec * pxPerSec}px` }}
                                    className="absolute bottom-0 h-3.5 border-l border-zinc-800 pl-1 font-mono text-[9px] tabular-nums text-zinc-500"
                                >
                                    {sec % 2 === 0 ? formatDurationShort(sec) : ""}
                                </div>
                            ))}
                        </div>
                    </div>

                    <div
                        style={{
                            transform: `translateX(${112 + currentTime * pxPerSec}px)`,
                            backgroundColor: accentHex,
                        }}
                        className="pointer-events-none absolute top-0 bottom-0 left-0 z-30 w-px"
                    >
                        <div
                            style={{ backgroundColor: accentHex }}
                            className="h-2.5 w-2.5 -translate-x-1 rotate-45"
                        />
                    </div>

                    <div className="divide-y divide-zinc-800/50">
                        {lines.map((line, lineIdx) => {
                            const voiceColor = resolveSingerHex(
                                singerColors,
                                defaultColors,
                                line.singer,
                                line.isGroup
                            );
                            const mainWords = (line.words ?? [])
                                .map((w, idx) => ({ w, idx }))
                                .filter((item) => !item.w.isBackground);
                            const bgWords = (line.words ?? [])
                                .map((w, idx) => ({ w, idx }))
                                .filter((item) => item.w.isBackground);
                            const hasBg = bgWords.length > 0;

                            return (
                                <div
                                    key={`${line.time}-${lineIdx}`}
                                    className={`flex ${hasBg ? "h-14" : "h-9"} ${
                                        lineIdx === activeLineIndex ? "bg-zinc-900/40" : ""
                                    }`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => onSeek(line.time)}
                                        className="sticky left-0 z-10 w-28 shrink-0 border-r border-zinc-800/80 bg-[#0c0c0e] px-2.5 flex flex-col justify-center text-left hover:bg-zinc-900 cursor-pointer"
                                    >
                                        <div className="flex items-center justify-between w-full">
                                            <span className="font-mono text-[10px] tabular-nums text-zinc-400">
                                                L{(lineIdx + 1).toString().padStart(2, "0")}
                                            </span>
                                            <span
                                                className="font-mono text-[9px]"
                                                style={{ color: voiceColor }}
                                            >
                                                {line.isGroup
                                                    ? "ALL"
                                                    : line.singer
                                                      ? `V${line.singer}`
                                                      : "—"}
                                            </span>
                                        </div>
                                        {hasBg && (
                                            <span className="font-mono text-[8px] uppercase text-zinc-600">
                                                + BG Lane
                                            </span>
                                        )}
                                    </button>

                                    <div className="relative flex-1">
                                        {mainWords.map(({ w, idx }) => {
                                            const left = w.start * pxPerSec;
                                            const width = Math.max(16, (w.end - w.start) * pxPerSec);
                                            const isSelected =
                                                selectedWord?.lineIdx === lineIdx &&
                                                selectedWord?.wordIdx === idx;

                                            return (
                                                <div
                                                    key={idx}
                                                    onPointerDown={(e) => {
                                                        e.stopPropagation();
                                                        onSelectWord({ lineIdx, wordIdx: idx });
                                                        dragStateRef.current = {
                                                            lineIdx,
                                                            wordIdx: idx,
                                                            mode: "move",
                                                            startX: e.clientX,
                                                            origStart: w.start,
                                                            origEnd: w.end,
                                                        };
                                                    }}
                                                    style={{
                                                        left: `${left}px`,
                                                        width: `${width}px`,
                                                        borderColor: isSelected
                                                            ? voiceColor
                                                            : "#3f3f46",
                                                    }}
                                                    className="absolute top-1.5 flex h-6 cursor-grab items-center overflow-hidden rounded border bg-zinc-900 px-1.5 text-[11px] font-medium text-zinc-100 active:cursor-grabbing"
                                                >
                                                    <div
                                                        onPointerDown={(e) => {
                                                            e.stopPropagation();
                                                            onSelectWord({ lineIdx, wordIdx: idx });
                                                            dragStateRef.current = {
                                                                lineIdx,
                                                                wordIdx: idx,
                                                                mode: "resize-start",
                                                                startX: e.clientX,
                                                                origStart: w.start,
                                                                origEnd: w.end,
                                                            };
                                                        }}
                                                        className="absolute top-0 bottom-0 left-0 w-1.5 cursor-ew-resize hover:bg-zinc-400/50"
                                                    />
                                                    <span className="truncate">{w.text}</span>
                                                    <div
                                                        onPointerDown={(e) => {
                                                            e.stopPropagation();
                                                            onSelectWord({ lineIdx, wordIdx: idx });
                                                            dragStateRef.current = {
                                                                lineIdx,
                                                                wordIdx: idx,
                                                                mode: "resize-end",
                                                                startX: e.clientX,
                                                                origStart: w.start,
                                                                origEnd: w.end,
                                                            };
                                                        }}
                                                        className="absolute top-0 right-0 bottom-0 w-1.5 cursor-ew-resize bg-zinc-700/60 hover:bg-zinc-300"
                                                    />
                                                </div>
                                            );
                                        })}

                                        {bgWords.map(({ w, idx }) => {
                                            const left = w.start * pxPerSec;
                                            const width = Math.max(16, (w.end - w.start) * pxPerSec);
                                            return (
                                                <div
                                                    key={idx}
                                                    onPointerDown={(e) => {
                                                        e.stopPropagation();
                                                        onSelectWord({ lineIdx, wordIdx: idx });
                                                        dragStateRef.current = {
                                                            lineIdx,
                                                            wordIdx: idx,
                                                            mode: "move",
                                                            startX: e.clientX,
                                                            origStart: w.start,
                                                            origEnd: w.end,
                                                        };
                                                    }}
                                                    style={{ left: `${left}px`, width: `${width}px` }}
                                                    className="absolute bottom-1 flex h-5 cursor-grab items-center overflow-hidden rounded border border-dashed border-zinc-700 bg-zinc-950 px-1.5 text-[10px] italic text-zinc-400"
                                                >
                                                    <span className="truncate">{w.text}</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}
