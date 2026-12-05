import { usePlayerStore } from "../../store/usePlayerStore.ts";
import { useUIStore } from "../../store/useUIStore.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Minimize2, Music2 } from "lucide-react";
import type { LyricLine } from "../../api/tracks.ts";
import {
    InstrumentalDots,
    LyricsBackgroundShader,
    makeSweepGradient,
    mixWithWhite,
    WordByWordLine,
} from "@matify/media";
import { ProgressBar } from "./ProgressBar.tsx";
import { Controls } from "./Controls.tsx";

const DEFAULT_SWEEP_GRADIENT =
    "linear-gradient(90deg, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.98) 38%, rgba(255,255,255,0.3) 62%, rgba(255,255,255,0.3) 100%)";

function usePrefersReducedMotion(): boolean {
    const [reduced, setReduced] = useState(() =>
        typeof window !== "undefined"
            ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
            : false
    );

    useEffect(() => {
        const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
        const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
        mediaQuery.addEventListener("change", onChange);
        return () => mediaQuery.removeEventListener("change", onChange);
    }, []);

    return reduced;
}

function LyricsView({ isFullscreen = false }: { isFullscreen?: boolean }) {
    const currentTrack = usePlayerStore((state) => state.currentTrack);
    const currentTime = usePlayerStore((state) => state.currentTime);
    const isPlaying = usePlayerStore((state) => state.isPlaying);
    const seek = usePlayerStore((state) => state.seek);
    const duration = usePlayerStore((state) => state.duration);
    const togglePlay = usePlayerStore((state) => state.togglePlay);
    const prevTrack = usePlayerStore((state) => state.prevTrack);
    const nextTrack = usePlayerStore((state) => state.nextTrack);
    const isShuffled = usePlayerStore((state) => state.isShuffled);
    const toggleShuffle = usePlayerStore((state) => state.toggleShuffle);
    const repeatMode = usePlayerStore((state) => state.repeatMode);
    const cycleRepeatMode = usePlayerStore((state) => state.cycleRepeatMode);
    const closeFullscreen = useUIStore((state) => state.closeFullscreen);
    const reducedMotion = usePrefersReducedMotion();
    const bgVideoRef = useRef<HTMLVideoElement | null>(null);
    const coverVideoRef = useRef<HTMLVideoElement | null>(null);

    const [lyrics, setLyrics] = useState<LyricLine[]>([]);
    const [singerColors, setSingerColors] = useState<Record<number, string>>({});
    const [loading, setLoading] = useState(true);

    const [isUserScrolling, setIsUserScrolling] = useState(false);
    const scrollTimeoutRef = useRef<number | null>(null);
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const activeLineRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!currentTrack) return;
        let cancelled = false;
        setLoading(true);

        fetch(`/api/tracks/${currentTrack.id}/lyrics`)
            .then((res) => res.json())
            .then((data) => {
                if (cancelled) return;
                const parsed: LyricLine[] = Array.isArray(data.parsed) ? [...data.parsed] : [];
                if (parsed.length > 0 && parsed[0].time > 3) {
                    parsed.unshift({ time: 0, text: "···" });
                }
                if (parsed.length > 0 && duration > 0 && duration - parsed[parsed.length - 1].time > 3) {
                    parsed.push({ time: duration, text: "···" });
                }

                setLyrics(parsed);
                setSingerColors(
                    data.singerColors && typeof data.singerColors === "object"
                        ? data.singerColors
                        : {}
                );
                setLoading(false);
            })
            .catch(() => {
                if (!cancelled) {
                    setLyrics([]);
                    setSingerColors({});
                    setLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [currentTrack, duration]);

    const activeIndex = useMemo(() => {
        return lyrics.findIndex((line, i) => {
            const nextTime = lyrics[i + 1]?.time ?? Infinity;
            return currentTime >= line.time && currentTime < nextTime;
        });
    }, [lyrics, currentTime]);

    const duetTheme = useMemo(() => {
        const hasCustomColors = Object.keys(singerColors).length > 0;
        const hasDuet =
            hasCustomColors ||
            lyrics.some((l) => (l.singer !== undefined && l.singer >= 2) || l.isGroup);
        if (!hasDuet) {
            return {
                hasDuet: false,
                colors: ["rgba(255,255,255,0.98)"],
                sweeps: [DEFAULT_SWEEP_GRADIENT],
                bothSweep: DEFAULT_SWEEP_GRADIENT,
            };
        }

        const palette = currentTrack?.colorPalette;
        const primaryRaw = palette?.lightVibrant || palette?.vibrant || "#93c5fd";
        const secondaryRaw =
            palette?.lightMuted && palette.lightMuted.toLowerCase() !== primaryRaw.toLowerCase()
                ? palette.lightMuted
                : "#fcd34d";

        const defaultColors = [
            mixWithWhite(primaryRaw, 52),
            mixWithWhite(secondaryRaw, 65),
            mixWithWhite("#a5b4fc", 58),
            mixWithWhite("#6ee7b7", 58),
            mixWithWhite("#fda4af", 58),
            mixWithWhite("#f9a8d4", 58),
        ];

        const maxSinger = Math.max(
            6,
            ...lyrics.map((l) => l.singer ?? 1),
            ...Object.keys(singerColors).map(Number)
        );
        const colors: string[] = [];
        for (let num = 1; num <= maxSinger; num++) {
            colors.push(singerColors[num] || defaultColors[(num - 1) % defaultColors.length]);
        }

        return {
            hasDuet: true,
            colors,
            sweeps: colors.map((c) => makeSweepGradient(c)),
            bothSweep: makeSweepGradient(colors[0], colors[1] ?? colors[0]),
        };
    }, [lyrics, currentTrack?.colorPalette, singerColors]);

    const handleUserScroll = () => {
        setIsUserScrolling(true);
        if (scrollTimeoutRef.current !== null) {
            window.clearTimeout(scrollTimeoutRef.current);
        }
        scrollTimeoutRef.current = window.setTimeout(() => {
            setIsUserScrolling(false);
        }, 3500);
    };

    useEffect(() => {
        return () => {
            if (scrollTimeoutRef.current !== null) {
                window.clearTimeout(scrollTimeoutRef.current);
            }
        };
    }, []);

    useEffect(() => {
        if (isUserScrolling) return;
        const lineEl = activeLineRef.current;
        const containerEl = scrollContainerRef.current;
        if (!lineEl || !containerEl) return;

        const targetTop =
            lineEl.offsetTop - containerEl.clientHeight * 0.42 + lineEl.clientHeight / 2;

        if (reducedMotion) {
            containerEl.scrollTop = targetTop;
            return;
        }

        let rafId = 0;
        let lastTime = performance.now();

        const step = (now: number) => {
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;

            const current = containerEl.scrollTop;
            const diff = targetTop - current;
            if (Math.abs(diff) < 0.5) {
                containerEl.scrollTop = targetTop;
                return;
            }

            // Critically-damped exponential approach (smooth & interruptible on rapid line changes)
            containerEl.scrollTop = current + diff * (1 - Math.exp(-8.5 * dt));
            rafId = requestAnimationFrame(step);
        };

        rafId = requestAnimationFrame(step);
        return () => cancelAnimationFrame(rafId);
    }, [activeIndex, isUserScrolling, reducedMotion]);

    const handleExitFullscreen = () => {
        if (document.fullscreenElement) {
            document.exitFullscreen?.().catch(() => {});
        }
        closeFullscreen();
    };

    return (
        <div
            className={`${
                isFullscreen ? "fixed inset-0 z-50" : "absolute inset-0 z-40"
            } flex bg-neutral-950 gap-12 overflow-hidden`}
        >
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <LyricsBackgroundShader
                    coverUrl={currentTrack?.coverUrl}
                    motionCoverUrl={currentTrack?.motion_cover_url}
                    colorPalette={currentTrack?.colorPalette}
                    reducedMotion={reducedMotion}
                    onVideoElement={(el) => {
                        bgVideoRef.current = el;
                    }}
                />
            </div>

            {isFullscreen && (
                <button
                    onClick={handleExitFullscreen}
                    title="Wyjdź z pełnego ekranu (Esc)"
                    className="fixed top-5 right-5 z-50 p-2.5 rounded-full bg-black/35 hover:bg-black/55 text-white/75 hover:text-white backdrop-blur-md transition-[background-color,color,transform] duration-150 active:scale-95 cursor-pointer"
                >
                    <Minimize2 className="size-5" />
                </button>
            )}

            {loading ? (
                <div className="flex-1 flex items-center justify-center relative z-10 text-white/50 text-lg font-medium">
                    Loading...
                </div>
            ) : lyrics.length === 0 ? (
                !isFullscreen && (
                    <div className="flex-1 flex flex-col items-center justify-center relative z-10 text-center px-6 gap-3">
                        <div className="w-14 h-14 rounded-2xl bg-white/10 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/60">
                            <Music2 className="w-7 h-7" />
                        </div>
                        <p className="text-xl font-semibold text-white/80">
                            Brak tekstu dla tego utworu
                        </p>
                        {currentTrack && (
                            <p className="text-sm text-white/45">
                                {currentTrack.artist} — {currentTrack.title}
                            </p>
                        )}
                    </div>
                )
            ) : (
                <div
                    className={`overflow-y-auto flex flex-col py-48 relative z-10 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] ${
                        isFullscreen
                            ? "flex-[1.35] px-12 lg:pl-20 lg:pr-6"
                            : "flex-1 px-12 md:px-20 max-w-5xl mx-auto w-full"
                    }`}
                    style={{
                        maskImage:
                            "linear-gradient(to bottom, transparent 0%, black 18%, black 80%, transparent 100%)",
                        WebkitMaskImage:
                            "linear-gradient(to bottom, transparent 0%, black 18%, black 80%, transparent 100%)",
                    }}
                    onWheel={handleUserScroll}
                    onTouchMove={handleUserScroll}
                    ref={scrollContainerRef}
                >
                    {lyrics.map((line, i) => {
                            const isActive = i === activeIndex;
                            const isPast = activeIndex !== -1 && i < activeIndex;
                            const isInstrumental =
                                line.text === "···" || line.text.trim() === "" || line.text === "♪";

                            const distance = activeIndex === -1 ? 0 : Math.abs(i - activeIndex);

                            if (isInstrumental) {
                                const nextTime = lyrics[i + 1]?.time ?? currentTime + 5;
                                return (
                                    <div
                                        key={`${line.time}-${i}`}
                                        className={`grid transition-[grid-template-rows,opacity,padding] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                                            isActive
                                                ? "grid-rows-[1fr] opacity-100 py-4"
                                                : "grid-rows-[0fr] opacity-0 py-0 pointer-events-none"
                                        }`}
                                    >
                                        <div className="min-h-0 overflow-hidden">
                                            <div
                                                className={`transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] origin-center ${
                                                    isActive ? "scale-100 opacity-100" : "scale-95 opacity-0"
                                                }`}
                                            >
                                                <InstrumentalDots
                                                    startTime={line.time}
                                                    endTime={nextTime}
                                                    currentTime={currentTime}
                                                    isActive={isActive}
                                                    isPlaying={isPlaying}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                );
                            }

                            const inactiveOpacity = isUserScrolling
                                ? 0.55
                                : Math.max(0.2, 0.45 - distance * 0.06);

                            const isGroupLine = Boolean(line.isGroup);
                            const singerIdx = Math.max(0, (line.singer ?? 1) - 1);
                            const isRightAligned =
                                !isGroupLine && line.singer !== undefined && line.singer % 2 === 0;
                            const lineSweep = !duetTheme.hasDuet
                                ? DEFAULT_SWEEP_GRADIENT
                                : isGroupLine
                                  ? duetTheme.bothSweep
                                  : duetTheme.sweeps[singerIdx % duetTheme.sweeps.length];

                            const plainTextColor = !duetTheme.hasDuet
                                ? undefined
                                : isGroupLine
                                  ? undefined
                                  : duetTheme.colors[singerIdx % duetTheme.colors.length];

                            return (
                                <div
                                    key={`${line.time}-${i}`}
                                    ref={isActive ? activeLineRef : null}
                                    onClick={() => seek(line.time)}
                                    style={{
                                        opacity: isActive ? 1 : inactiveOpacity,
                                        ...(plainTextColor && !(line.words && line.words.length > 0)
                                            ? { color: plainTextColor }
                                            : {}),
                                    }}
                                    className={`max-w-[92%] tracking-[-0.025em] cursor-pointer transition-opacity duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                                        isFullscreen
                                            ? "text-3xl md:text-4xl xl:text-[2.75rem] leading-[1.22] py-4"
                                            : "text-4xl md:text-5xl xl:text-[3.5rem] leading-[1.2] py-5 md:py-6"
                                    } ${
                                        isRightAligned
                                            ? "self-end text-right"
                                            : "self-start text-left"
                                    } ${
                                        isActive
                                            ? "font-black text-white"
                                            : "font-bold text-white [@media(hover:hover)]:hover:!opacity-80"
                                    }`}
                                >
                                    {line.words && line.words.length > 0 ? (
                                        <WordByWordLine
                                            words={line.words}
                                            isActive={isActive}
                                            isPast={isPast}
                                            isPlaying={isPlaying}
                                            currentTime={currentTime}
                                            reducedMotion={reducedMotion}
                                            alignRight={isRightAligned}
                                            sweepGradient={lineSweep}
                                        />
                                    ) : isGroupLine && duetTheme.hasDuet ? (
                                        <span
                                            className="bg-clip-text text-transparent"
                                            style={{
                                                backgroundImage: `linear-gradient(90deg, ${duetTheme.colors[0]}, ${duetTheme.colors[1]})`,
                                                WebkitBackgroundClip: "text",
                                                WebkitTextFillColor: "transparent",
                                            }}
                                        >
                                            {line.text}
                                        </span>
                                    ) : (
                                        <span>{line.text}</span>
                                    )}
                                </div>
                        );
                    })}
                </div>
            )}

            {isFullscreen && (
                <div className="flex-1 hidden lg:flex flex-col items-center justify-center px-6 relative z-10">
                    <div className="w-[min(36vw,640px)] max-w-full flex flex-col">
                        <div className="aspect-square w-full rounded-xl overflow-hidden relative shadow-2xl bg-neutral-900/60">
                            {currentTrack?.coverUrl && (
                                <img
                                    src={currentTrack.coverUrl}
                                    alt={currentTrack.title}
                                    className="w-full h-full object-cover"
                                />
                            )}
                            {currentTrack?.motion_cover_url && (
                                <video
                                    ref={coverVideoRef}
                                    src={currentTrack.motion_cover_url}
                                    autoPlay
                                    loop
                                    muted
                                    playsInline
                                    onLoadedData={() => {
                                        const bg = bgVideoRef.current;
                                        const cover = coverVideoRef.current;
                                        if (bg && cover && bg.readyState >= 2) {
                                            cover.currentTime = bg.currentTime;
                                        }
                                    }}
                                    onTimeUpdate={() => {
                                        const bg = bgVideoRef.current;
                                        const cover = coverVideoRef.current;
                                        if (bg && cover && bg.readyState >= 2 && Math.abs(cover.currentTime - bg.currentTime) > 0.1) {
                                            cover.currentTime = bg.currentTime;
                                        }
                                    }}
                                    className="absolute inset-0 w-full h-full object-cover"
                                />
                            )}
                        </div>

                        <div className="mt-5">
                            <ProgressBar
                                currentTime={currentTime}
                                duration={duration}
                                onSeek={seek}
                            />
                        </div>

                        {currentTrack && (
                            <div className="mt-4 text-center min-w-0">
                                <h2 className="text-3xl xl:text-4xl font-bold text-white tracking-[-0.02em] truncate">
                                    {currentTrack.title}
                                </h2>
                                <p className="text-lg text-white/75 font-medium mt-1 truncate">
                                    {currentTrack.artist || "Unknown Artist"}
                                </p>
                            </div>
                        )}

                        <div className="mt-5 flex justify-center scale-125 origin-center">
                            <Controls
                                isPlaying={isPlaying}
                                isShuffled={isShuffled}
                                repeatMode={repeatMode}
                                onTogglePlay={togglePlay}
                                onPrev={prevTrack}
                                onNext={nextTrack}
                                onToggleShuffle={toggleShuffle}
                                onCycleRepeat={cycleRepeatMode}
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default LyricsView;