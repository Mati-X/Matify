import { usePlayerStore } from "../../store/usePlayerStore.ts";
import { useUIStore } from "../../store/useUIStore.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Minimize2, Music2 } from "lucide-react";
import type { LyricLine, LyricWord } from "../../api/tracks.ts";
import InstrumentalDots from "./InstrumentalDots.tsx";
import LyricsBackgroundShader from "./LyricsBackgroundShader.tsx";
import { ProgressBar } from "./ProgressBar.tsx";
import { Controls } from "./Controls.tsx";

const DEFAULT_SWEEP_GRADIENT =
    "linear-gradient(90deg, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.98) 38%, rgba(255,255,255,0.3) 62%, rgba(255,255,255,0.3) 100%)";
const VISUAL_LEAD_SEC = 0.035;

function makeSweepGradient(litColor: string, secondLitColor?: string): string {
    const endLit = secondLitColor ?? litColor;
    return `linear-gradient(90deg, ${litColor} 0%, ${endLit} 38%, rgba(255,255,255,0.3) 62%, rgba(255,255,255,0.3) 100%)`;
}

function mixWithWhite(hex: string, colorWeightPercent: number): string {
    return `color-mix(in srgb, ${hex} ${colorWeightPercent}%, #ffffff)`;
}

function clamp01(value: number): number {
    return value < 0 ? 0 : value > 1 ? 1 : value;
}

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

interface WordLineProps {
    words: LyricWord[];
    isActive: boolean;
    isPast: boolean;
    isPlaying: boolean;
    currentTime: number;
    reducedMotion: boolean;
    alignRight?: boolean;
    sweepGradient: string;
}

function WordByWordLine({
    words,
    isActive,
    isPast,
    isPlaying,
    currentTime,
    reducedMotion,
    alignRight = false,
    sweepGradient,
}: WordLineProps) {
    const wordRefs = useRef<(HTMLSpanElement | null)[]>([]);
    const anchorRef = useRef({ time: currentTime, perf: performance.now() });
    const lineEndTime = words[words.length - 1]?.end ?? 0;

    useEffect(() => {
        anchorRef.current = { time: currentTime, perf: performance.now() };
    }, [currentTime, isPlaying]);

    useEffect(() => {
        const getLiveTime = (): number => {
            const audioEl = document.querySelector("audio");
            if (audioEl && !Number.isNaN(audioEl.currentTime)) {
                return audioEl.currentTime;
            }
            const elapsed = isPlaying ? (performance.now() - anchorRef.current.perf) / 1000 : 0;
            return anchorRef.current.time + elapsed;
        };

        const applyWords = (time: number): boolean => {
            let anyInProgress = false;

            for (let i = 0; i < words.length; i++) {
                const el = wordRefs.current[i];
                if (!el) continue;

                const word = words[i];
                let progress: number;

                if (!isActive && !isPast) {
                    progress = 0;
                } else if (isPast && time >= lineEndTime) {
                    progress = 1;
                } else {
                    const dur = Math.max(0.05, word.end - word.start);
                    progress = clamp01((time + VISUAL_LEAD_SEC - word.start) / dur);
                }

                if (progress > 0 && progress < 1) {
                    anyInProgress = true;
                }

                el.style.backgroundPosition = `${(1 - progress) * 100}% 0`;

                if ((isActive || (isPast && time < lineEndTime)) && !reducedMotion) {
                    const isCurrentWord = progress > 0 && progress < 1;
                    const lift = isCurrentWord ? Math.sin(progress * Math.PI) : 0;
                    el.style.transform = `translate3d(0, ${(-1.25 * lift).toFixed(2)}px, 0)`;
                } else {
                    el.style.transform = "translate3d(0, 0, 0)";
                }
            }

            return anyInProgress;
        };

        const initialTime = getLiveTime();
        const stillInProgress = applyWords(initialTime);
        const needsLoop = isPlaying && (isActive || (isPast && (stillInProgress || initialTime < lineEndTime)));

        if (!needsLoop) return;

        let rafId = 0;
        const tick = () => {
            const liveTime = getLiveTime();
            const active = applyWords(liveTime);
            if (isActive || active || liveTime < lineEndTime) {
                rafId = requestAnimationFrame(tick);
            }
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [words, isActive, isPast, isPlaying, reducedMotion, lineEndTime]);

    let parenDepth = 0;

    return (
        <span
            className={`inline-flex flex-wrap items-baseline gap-y-1 ${alignRight ? "justify-end" : ""}`}
        >
            {words.map((word, idx) => {
                const isLast = idx === words.length - 1;
                const noTrailingSpace = word.text.endsWith("-") || isLast;
                const startsParen = word.text.startsWith("(");
                const isBacking = parenDepth > 0 || startsParen;
                parenDepth += (word.text.match(/\(/g)?.length ?? 0) - (word.text.match(/\)/g)?.length ?? 0);
                parenDepth = Math.max(0, parenDepth);

                return (
                    <span
                        key={`${word.start}-${idx}`}
                        ref={(el) => {
                            wordRefs.current[idx] = el;
                        }}
                        className={`inline-block bg-clip-text text-transparent select-none ${
                            isBacking ? "text-[0.82em] font-semibold" : ""
                        } ${noTrailingSpace ? "" : "mr-[0.26em]"}`}
                        style={{
                            backgroundImage: sweepGradient,
                            backgroundSize: "260% 100%",
                            backgroundPosition: isPast ? "0% 0" : "100% 0",
                            WebkitBackgroundClip: "text",
                            WebkitTextFillColor: "transparent",
                            willChange: isActive && !reducedMotion ? "transform, background-position" : "auto",
                        }}
                    >
                        {word.text}
                    </span>
                );
            })}
        </span>
    );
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
                setLoading(false);
            })
            .catch(() => {
                if (!cancelled) {
                    setLyrics([]);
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
        const hasDuet = lyrics.some((l) => l.singer === 2 || l.singer === 3);
        if (!hasDuet) {
            return {
                hasDuet: false,
                v1Color: "rgba(255,255,255,0.98)",
                v2Color: "rgba(255,255,255,0.98)",
                v1Sweep: DEFAULT_SWEEP_GRADIENT,
                v2Sweep: DEFAULT_SWEEP_GRADIENT,
                bothSweep: DEFAULT_SWEEP_GRADIENT,
            };
        }

        const palette = currentTrack?.colorPalette;
        const primaryRaw = palette?.lightVibrant || palette?.vibrant || "#93c5fd";
        const secondaryRaw =
            palette?.lightMuted && palette.lightMuted.toLowerCase() !== primaryRaw.toLowerCase()
                ? palette.lightMuted
                : "#fcd34d";

        const v1Color = mixWithWhite(primaryRaw, 52);
        const v2Color = mixWithWhite(secondaryRaw, 65);

        return {
            hasDuet: true,
            v1Color,
            v2Color,
            v1Sweep: makeSweepGradient(v1Color),
            v2Sweep: makeSweepGradient(v2Color),
            bothSweep: makeSweepGradient(v1Color, v2Color),
        };
    }, [lyrics, currentTrack?.colorPalette]);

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

                            const isSecondSinger = line.singer === 2;
                            const isBothSingers = line.singer === 3;
                            const lineSweep = !duetTheme.hasDuet
                                ? DEFAULT_SWEEP_GRADIENT
                                : isBothSingers
                                  ? duetTheme.bothSweep
                                  : isSecondSinger
                                    ? duetTheme.v2Sweep
                                    : duetTheme.v1Sweep;

                            const plainTextColor = !duetTheme.hasDuet
                                ? undefined
                                : isBothSingers
                                  ? undefined
                                  : isSecondSinger
                                    ? duetTheme.v2Color
                                    : duetTheme.v1Color;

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
                                        isSecondSinger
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
                                            alignRight={isSecondSinger}
                                            sweepGradient={lineSweep}
                                        />
                                    ) : isBothSingers && duetTheme.hasDuet ? (
                                        <span
                                            className="bg-clip-text text-transparent"
                                            style={{
                                                backgroundImage: `linear-gradient(90deg, ${duetTheme.v1Color}, ${duetTheme.v2Color})`,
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