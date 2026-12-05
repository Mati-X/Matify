import { useEffect, useMemo, useRef, useState } from "react";
import { Music2 } from "lucide-react";
import type { ColorPalette, LyricLine, LyricWord } from "@matify/types";
import { InstrumentalDots } from "./InstrumentalDots.tsx";
import { LyricsBackgroundShader } from "./LyricsBackgroundShader.tsx";

const DEFAULT_SWEEP_GRADIENT =
    "linear-gradient(90deg, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.98) 38%, rgba(255,255,255,0.3) 62%, rgba(255,255,255,0.3) 100%)";
const VISUAL_LEAD_SEC = 0.035;

export function makeSweepGradient(litColor: string, secondLitColor?: string): string {
    const endLit = secondLitColor ?? litColor;
    return `linear-gradient(90deg, ${litColor} 0%, ${endLit} 38%, rgba(255,255,255,0.3) 62%, rgba(255,255,255,0.3) 100%)`;
}

export function mixWithWhite(hex: string, colorWeightPercent: number): string {
    return `color-mix(in srgb, ${hex} ${colorWeightPercent}%, #ffffff)`;
}

/**
 * Lightens a hex color toward white so it stays legible over the fluid cover shader,
 * returning a pure #rrggbb hex string suitable for <input type="color"> and swatches.
 */
export function tintHexWithWhite(hex: string, colorRatio = 0.62): string {
    const clean = hex.replace("#", "").trim();
    const normalized =
        clean.length === 3
            ? clean
                  .split("")
                  .map((c) => c + c)
                  .join("")
            : clean.slice(0, 6);
    if (!/^[0-9a-f]{6}$/i.test(normalized)) return "#e4e4e7";
    const r = Number.parseInt(normalized.slice(0, 2), 16);
    const g = Number.parseInt(normalized.slice(2, 4), 16);
    const b = Number.parseInt(normalized.slice(4, 6), 16);
    const mix = (ch: number) =>
        Math.round(ch * colorRatio + 255 * (1 - colorRatio))
            .toString(16)
            .padStart(2, "0");
    return `#${mix(r)}${mix(g)}${mix(b)}`;
}

export interface CoverSwatch {
    label: string;
    hex: string;
}

/**
 * Builds suggested vocal colors directly from the track's cover palette (plus balanced fallbacks).
 */
export function extractCoverSwatches(palette?: ColorPalette | null): CoverSwatch[] {
    const seen = new Set<string>();
    const out: CoverSwatch[] = [];

    const pushUnique = (label: string, rawHex: string | undefined, ratio: number) => {
        if (!rawHex || !rawHex.startsWith("#")) return;
        const tinted = tintHexWithWhite(rawHex, ratio).toLowerCase();
        if (seen.has(tinted)) return;
        seen.add(tinted);
        out.push({ label, hex: tinted });
    };

    pushUnique("Cover Light Vibrant", palette?.lightVibrant, 0.72);
    pushUnique("Cover Vibrant", palette?.vibrant, 0.6);
    pushUnique("Cover Light Muted", palette?.lightMuted, 0.78);
    pushUnique("Cover Muted", palette?.muted, 0.64);
    pushUnique("Cover Deep Tint", palette?.darkVibrant, 0.48);

    // Pure raw vibrant if distinct
    if (palette?.lightVibrant) pushUnique("Raw Light", palette.lightVibrant, 0.92);
    if (palette?.vibrant) pushUnique("Raw Vibrant", palette.vibrant, 0.85);

    const studioFallbacks: [string, string][] = [
        ["Ice Blue", "#93c5fd"],
        ["Warm Gold", "#fcd34d"],
        ["Soft Indigo", "#a5b4fc"],
        ["Mint", "#6ee7b7"],
        ["Coral Rose", "#fda4af"],
        ["Pure White", "#f4f4f5"],
    ];

    for (const [label, hex] of studioFallbacks) {
        const lower = hex.toLowerCase();
        if (!seen.has(lower)) {
            seen.add(lower);
            out.push({ label, hex: lower });
        }
    }

    return out;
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
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
        mq.addEventListener("change", onChange);
        return () => mq.removeEventListener("change", onChange);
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
    audioElement?: HTMLAudioElement | null;
}

export function WordByWordLine({
    words,
    isActive,
    isPast,
    isPlaying,
    currentTime,
    reducedMotion,
    alignRight = false,
    sweepGradient,
    audioElement,
}: WordLineProps) {
    const wordRefs = useRef<(HTMLSpanElement | null)[]>([]);
    const anchorRef = useRef({ time: currentTime, perf: performance.now() });
    const lineEndTime = words[words.length - 1]?.end ?? 0;

    useEffect(() => {
        anchorRef.current = { time: currentTime, perf: performance.now() };
    }, [currentTime, isPlaying]);

    useEffect(() => {
        const getLiveTime = (): number => {
            const targetAudio = audioElement ?? document.querySelector("audio");
            if (targetAudio && !Number.isNaN(targetAudio.currentTime)) {
                return targetAudio.currentTime;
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
        const needsLoop =
            isPlaying && (isActive || (isPast && (stillInProgress || initialTime < lineEndTime)));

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
    }, [words, isActive, isPast, isPlaying, reducedMotion, lineEndTime, audioElement]);

    let parenDepth = 0;

    return (
        <span
            className={`inline-flex flex-wrap items-baseline gap-y-1 ${alignRight ? "justify-end" : ""}`}
        >
            {words.map((word, idx) => {
                const isLast = idx === words.length - 1;
                const noTrailingSpace = word.text.endsWith("-") || isLast;
                const startsParen = word.text.startsWith("(");
                const isBacking = word.isBackground || parenDepth > 0 || startsParen;
                parenDepth +=
                    (word.text.match(/\(/g)?.length ?? 0) - (word.text.match(/\)/g)?.length ?? 0);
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
                            willChange:
                                isActive && !reducedMotion ? "transform, background-position" : "auto",
                        }}
                    >
                        {word.text}
                    </span>
                );
            })}
        </span>
    );
}

export interface LyricsStageProps {
    lines: LyricLine[];
    currentTime: number;
    duration?: number;
    isPlaying: boolean;
    onSeek: (timeSec: number) => void;
    coverUrl?: string | null;
    motionCoverUrl?: string | null;
    colorPalette?: ColorPalette | null;
    singerColors?: Record<number, string>;
    trackTitle?: string;
    trackArtist?: string | null;
    audioElement?: HTMLAudioElement | null;
}

/**
 * Full-bleed non-fullscreen Matify Lyrics experience (shader background + smooth scroll + word sweep, no cover sidebar).
 */
export function LyricsStage({
    lines,
    currentTime,
    duration = 0,
    isPlaying,
    onSeek,
    coverUrl,
    motionCoverUrl,
    colorPalette,
    singerColors,
    trackTitle,
    trackArtist,
    audioElement,
}: LyricsStageProps) {
    const reducedMotion = usePrefersReducedMotion();
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const activeLineRef = useRef<HTMLDivElement | null>(null);
    const [isUserScrolling, setIsUserScrolling] = useState(false);
    const scrollTimeoutRef = useRef<number | null>(null);

    const stagedLyrics = useMemo(() => {
        const copy = [...lines];
        if (copy.length > 0 && copy[0].time > 3 && copy[0].text !== "···") {
            copy.unshift({ time: 0, text: "···" });
        }
        if (
            copy.length > 0 &&
            duration > 0 &&
            duration - copy[copy.length - 1].time > 3 &&
            copy[copy.length - 1].text !== "···"
        ) {
            copy.push({ time: duration, text: "···" });
        }
        return copy;
    }, [lines, duration]);

    const activeIndex = useMemo(() => {
        return stagedLyrics.findIndex((line, i) => {
            const nextTime = stagedLyrics[i + 1]?.time ?? Infinity;
            return currentTime >= line.time && currentTime < nextTime;
        });
    }, [stagedLyrics, currentTime]);

    const duetTheme = useMemo(() => {
        const hasCustomColors = Boolean(singerColors && Object.keys(singerColors).length > 0);
        const hasDuet =
            hasCustomColors ||
            stagedLyrics.some((l) => (l.singer !== undefined && l.singer >= 2) || l.isGroup);

        if (!hasDuet) {
            return {
                hasDuet: false,
                colors: ["rgba(255,255,255,0.98)"],
                sweeps: [DEFAULT_SWEEP_GRADIENT],
                bothSweep: DEFAULT_SWEEP_GRADIENT,
            };
        }

        const primaryRaw = colorPalette?.lightVibrant || colorPalette?.vibrant || "#93c5fd";
        const secondaryRaw =
            colorPalette?.lightMuted &&
            colorPalette.lightMuted.toLowerCase() !== primaryRaw.toLowerCase()
                ? colorPalette.lightMuted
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
            ...stagedLyrics.map((l) => l.singer ?? 1),
            ...Object.keys(singerColors ?? {}).map(Number)
        );

        const colors: string[] = [];
        for (let num = 1; num <= maxSinger; num++) {
            const custom = singerColors?.[num];
            colors.push(custom || defaultColors[(num - 1) % defaultColors.length]);
        }

        return {
            hasDuet: true,
            colors,
            sweeps: colors.map((c) => makeSweepGradient(c)),
            bothSweep: makeSweepGradient(colors[0], colors[1] ?? colors[0]),
        };
    }, [stagedLyrics, colorPalette, singerColors]);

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

            containerEl.scrollTop = current + diff * (1 - Math.exp(-8.5 * dt));
            rafId = requestAnimationFrame(step);
        };

        rafId = requestAnimationFrame(step);
        return () => cancelAnimationFrame(rafId);
    }, [activeIndex, isUserScrolling, reducedMotion]);

    return (
        <div className="relative flex flex-1 h-full w-full bg-neutral-950 overflow-hidden">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <LyricsBackgroundShader
                    coverUrl={coverUrl}
                    motionCoverUrl={motionCoverUrl}
                    colorPalette={colorPalette}
                    reducedMotion={reducedMotion}
                />
            </div>

            {stagedLyrics.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center relative z-10 text-center px-6 gap-3">
                    <div className="w-14 h-14 rounded-2xl bg-white/10 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/60">
                        <Music2 className="w-7 h-7" />
                    </div>
                    <p className="text-xl font-semibold text-white/80">
                        Brak tekstu dla tego utworu
                    </p>
                    {(trackArtist || trackTitle) && (
                        <p className="text-sm text-white/45">
                            {trackArtist} — {trackTitle}
                        </p>
                    )}
                </div>
            ) : (
                <div
                    className="overflow-y-auto flex flex-col py-48 relative z-10 flex-1 px-12 md:px-20 max-w-5xl mx-auto w-full [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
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
                    {stagedLyrics.map((line, i) => {
                        const isActive = i === activeIndex;
                        const isPast = activeIndex !== -1 && i < activeIndex;
                        const isInstrumental =
                            line.text === "···" || line.text.trim() === "" || line.text === "♪";
                        const distance = activeIndex === -1 ? 0 : Math.abs(i - activeIndex);

                        if (isInstrumental) {
                            const nextTime = stagedLyrics[i + 1]?.time ?? currentTime + 5;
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
                                                isActive
                                                    ? "scale-100 opacity-100"
                                                    : "scale-95 opacity-0"
                                            }`}
                                        >
                                            <InstrumentalDots
                                                startTime={line.time}
                                                endTime={nextTime}
                                                currentTime={currentTime}
                                                isActive={isActive}
                                                isPlaying={isPlaying}
                                                audioElement={audioElement}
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
                                onClick={() => onSeek(line.time)}
                                style={{
                                    opacity: isActive ? 1 : inactiveOpacity,
                                    ...(plainTextColor && !(line.words && line.words.length > 0)
                                        ? { color: plainTextColor }
                                        : {}),
                                }}
                                className={`max-w-[92%] tracking-[-0.025em] cursor-pointer transition-opacity duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] text-4xl md:text-5xl xl:text-[3.5rem] leading-[1.2] py-5 md:py-6 ${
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
                                        audioElement={audioElement}
                                    />
                                ) : isGroupLine && duetTheme.hasDuet ? (
                                    <span
                                        className="bg-clip-text text-transparent"
                                        style={{
                                            backgroundImage: `linear-gradient(90deg, ${duetTheme.colors[0]}, ${duetTheme.colors[1] ?? duetTheme.colors[0]})`,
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
        </div>
    );
}
