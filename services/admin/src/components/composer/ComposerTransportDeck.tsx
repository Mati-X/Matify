import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import type { LyricLine } from "@matify/types";
import { CustomSlider } from "@matify/media";
import { Pause, Play, SkipBack, Volume1, Volume2, VolumeX } from "lucide-react";
import { formatLrcTimestamp } from "../../utils/lyricsCodec.ts";
import { SPEED_OPTIONS, type PlaybackSpeed } from "./composerUtils.ts";

interface ComposerTransportDeckProps {
    lines: LyricLine[];
    activeLineIndex: number;
    currentTime: number;
    totalDurationSec: number;
    isPlaying: boolean;
    playbackRate: PlaybackSpeed;
    volume: number;
    isMuted: boolean;
    accentHex: string;
    isScrubbingRef: MutableRefObject<boolean>;
    onTogglePlay: () => void;
    onSeek: (sec: number) => void;
    onChangePlaybackRate: (rate: PlaybackSpeed) => void;
    onChangeVolume: (val: number) => void;
    onToggleMute: () => void;
}

export function ComposerTransportDeck({
    lines,
    activeLineIndex,
    currentTime,
    totalDurationSec,
    isPlaying,
    playbackRate,
    volume,
    isMuted,
    accentHex,
    isScrubbingRef,
    onTogglePlay,
    onSeek,
    onChangePlaybackRate,
    onChangeVolume,
    onToggleMute,
}: ComposerTransportDeckProps) {
    const seekBarRef = useRef<HTMLDivElement>(null);
    const [hoverSeekTime, setHoverSeekTime] = useState<{ time: number; ratio: number } | null>(
        null
    );

    const seekFromClientX = useCallback(
        (clientX: number) => {
            const bar = seekBarRef.current;
            if (!bar) return;
            const rect = bar.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
            onSeek(ratio * totalDurationSec);
        },
        [onSeek, totalDurationSec]
    );

    useEffect(() => {
        const onMove = (e: PointerEvent) => {
            if (!isScrubbingRef.current) return;
            seekFromClientX(e.clientX);
        };
        const onUp = () => {
            isScrubbingRef.current = false;
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        return () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
        };
    }, [isScrubbingRef, seekFromClientX]);

    const progressPercent =
        totalDurationSec > 0 ? Math.min(100, (currentTime / totalDurationSec) * 100) : 0;

    return (
        <footer className="shrink-0 border-t border-zinc-800/90 bg-[#0c0c0e]">
            <div
                ref={seekBarRef}
                onPointerDown={(e) => {
                    isScrubbingRef.current = true;
                    seekFromClientX(e.clientX);
                }}
                onPointerMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    setHoverSeekTime({ time: ratio * totalDurationSec, ratio });
                }}
                onPointerLeave={() => setHoverSeekTime(null)}
                className="group relative h-3.5 w-full cursor-pointer flex items-center bg-[#09090b]"
            >
                <div className="relative h-1.5 group-hover:h-2 w-full bg-zinc-900 transition-all overflow-hidden">
                    {lines.map((l, idx) => {
                        const leftPct = (l.time / totalDurationSec) * 100;
                        if (leftPct < 0 || leftPct > 100) return null;
                        return (
                            <span
                                key={idx}
                                style={{ left: `${leftPct}%` }}
                                className="pointer-events-none absolute top-0 bottom-0 w-px bg-zinc-700/70"
                            />
                        );
                    })}
                    <div
                        style={{ width: `${progressPercent}%`, backgroundColor: accentHex }}
                        className="h-full"
                    />
                </div>

                <div
                    style={{ left: `${progressPercent}%` }}
                    className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-3 w-3 rounded-full bg-zinc-100 border border-zinc-950 opacity-0 group-hover:opacity-100 transition-opacity"
                />

                {hoverSeekTime && (
                    <div
                        style={{ left: `${hoverSeekTime.ratio * 100}%` }}
                        className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-200"
                    >
                        {formatLrcTimestamp(hoverSeekTime.time)}
                    </div>
                )}
            </div>

            <div className="h-14 px-5 grid grid-cols-3 items-center gap-4">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="rounded border border-zinc-800 bg-[#09090b] px-2.5 py-1 font-mono text-xs tabular-nums">
                        <span className="text-zinc-100 font-semibold">
                            {formatLrcTimestamp(currentTime)}
                        </span>
                        <span className="mx-1.5 text-zinc-600">/</span>
                        <span className="text-zinc-500">
                            {formatLrcTimestamp(totalDurationSec)}
                        </span>
                    </div>
                    {activeLineIndex !== -1 && lines[activeLineIndex] && (
                        <p className="hidden lg:block truncate text-xs text-zinc-400">
                            <span className="font-mono text-[10px] text-zinc-600 mr-1.5">
                                L{(activeLineIndex + 1).toString().padStart(2, "0")}
                            </span>
                            {lines[activeLineIndex].text}
                        </p>
                    )}
                </div>

                <div className="flex items-center justify-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => onSeek(0)}
                        title="Jump to 0:00"
                        className="rounded-md p-2 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 cursor-pointer"
                    >
                        <SkipBack className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        onClick={() => onSeek(currentTime - 5)}
                        className="rounded-md border border-zinc-800/80 bg-[#09090b] px-2 py-1 font-mono text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                    >
                        -5s
                    </button>
                    <button
                        type="button"
                        onClick={() => onSeek(currentTime - 0.5)}
                        className="rounded-md border border-zinc-800/80 bg-[#09090b] px-2 py-1 font-mono text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                    >
                        -0.5s
                    </button>

                    <button
                        type="button"
                        onClick={onTogglePlay}
                        aria-label={isPlaying ? "Pause" : "Play"}
                        className="mx-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-zinc-100 text-zinc-950 hover:bg-white cursor-pointer"
                    >
                        {isPlaying ? (
                            <Pause className="h-4 w-4 fill-current" />
                        ) : (
                            <Play className="h-4 w-4 fill-current translate-x-px" />
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={() => onSeek(currentTime + 0.5)}
                        className="rounded-md border border-zinc-800/80 bg-[#09090b] px-2 py-1 font-mono text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                    >
                        +0.5s
                    </button>
                    <button
                        type="button"
                        onClick={() => onSeek(currentTime + 5)}
                        className="rounded-md border border-zinc-800/80 bg-[#09090b] px-2 py-1 font-mono text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                    >
                        +5s
                    </button>
                </div>

                <div className="flex items-center justify-end gap-4">
                    <div className="flex items-center gap-1.5">
                        <span className="hidden xl:inline font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                            Tempo
                        </span>
                        <div className="flex items-center rounded-md border border-zinc-800 bg-[#09090b] p-0.5">
                            {SPEED_OPTIONS.map((rate) => (
                                <button
                                    key={rate}
                                    type="button"
                                    onClick={() => onChangePlaybackRate(rate)}
                                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums transition-colors cursor-pointer ${
                                        playbackRate === rate
                                            ? "bg-zinc-800 text-zinc-100 font-semibold"
                                            : "text-zinc-500 hover:text-zinc-300"
                                    }`}
                                >
                                    {rate}×
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onToggleMute}
                            title={isMuted ? "Unmute" : "Mute"}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 cursor-pointer"
                        >
                            {isMuted || volume === 0 ? (
                                <VolumeX className="h-4 w-4 text-zinc-500" />
                            ) : volume < 0.5 ? (
                                <Volume1 className="h-4 w-4" />
                            ) : (
                                <Volume2 className="h-4 w-4" />
                            )}
                        </button>
                        <CustomSlider
                            ariaLabel="Volume"
                            min={0}
                            max={1}
                            step={0.01}
                            value={isMuted ? 0 : volume}
                            active={!isMuted}
                            size="sm"
                            onChange={onChangeVolume}
                            className="w-24"
                            ringClassName="ring-[#0c0c0e]"
                        />
                        <span className="w-8 text-right font-mono text-[10px] tabular-nums text-zinc-500">
                            {isMuted ? "0%" : `${Math.round(volume * 100)}%`}
                        </span>
                    </div>
                </div>
            </div>
        </footer>
    );
}
