import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LyricLine, LyricWord, Track } from "@matify/types";
import {
    CustomSlider,
    extractCoverSwatches,
    LyricsStage,
    tintHexWithWhite,
    useHlsAudio,
} from "@matify/media";
import {
    Check,
    ChevronLeft,
    ChevronRight,
    Eye,
    ListMusic,
    Palette,
    Pause,
    Play,
    Plus,
    RotateCcw,
    SkipBack,
    SlidersHorizontal,
    Sparkles,
    Volume1,
    Volume2,
    VolumeX,
    X,
} from "lucide-react";
import {
    formatLrcTimestamp,
    parseLrc,
    parseSingerColors,
    serializeEnhancedLrc,
} from "../utils/lyricsCodec.ts";

interface LyricsComposerProps {
    track: Track;
    initialLrc: string;
    onApply: (newLrc: string) => void;
    onClose: () => void;
}

type ComposerTab = "lyrics" | "tap" | "timeline" | "preview";
type PlaybackSpeed = 0.5 | 0.75 | 1 | 1.25 | 1.5;

const SPEED_OPTIONS: readonly PlaybackSpeed[] = [0.5, 0.75, 1, 1.25, 1.5];

function formatDurationShort(sec: number): string {
    const safe = Math.max(0, sec);
    const m = Math.floor(safe / 60);
    const s = Math.floor(safe % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
}

function advanceWordCursor(
    lines: LyricLine[],
    lineIdx: number,
    wordIdx: number
): { lineIdx: number; wordIdx: number } | null {
    const currentWords = lines[lineIdx]?.words;
    if (currentWords && wordIdx + 1 < currentWords.length) {
        return { lineIdx, wordIdx: wordIdx + 1 };
    }
    for (let i = lineIdx + 1; i < lines.length; i++) {
        if (lines[i].words && lines[i].words!.length > 0) {
            return { lineIdx: i, wordIdx: 0 };
        }
    }
    return null;
}

function retreatWordCursor(
    lines: LyricLine[],
    lineIdx: number,
    wordIdx: number
): { lineIdx: number; wordIdx: number } | null {
    if (wordIdx > 0) {
        return { lineIdx, wordIdx: wordIdx - 1 };
    }
    for (let i = lineIdx - 1; i >= 0; i--) {
        const w = lines[i]?.words;
        if (w && w.length > 0) {
            return { lineIdx: i, wordIdx: w.length - 1 };
        }
    }
    return null;
}

function LyricsComposer({ track, initialLrc, onApply, onClose }: LyricsComposerProps) {
    const audioRef = useRef<HTMLAudioElement>(null);
    useHlsAudio(audioRef, track.hlsManifestUrl);

    const [lines, setLines] = useState<LyricLine[]>(() => parseLrc(initialLrc));
    const [singerColors, setSingerColors] = useState<Record<number, string>>(() =>
        parseSingerColors(initialLrc)
    );
    const [activeColorSinger, setActiveColorSinger] = useState<number>(1);
    const [singerSlots, setSingerSlots] = useState<number>(() => {
        const parsed = parseLrc(initialLrc);
        const colors = parseSingerColors(initialLrc);
        return Math.max(
            4,
            ...parsed.map((l) => l.singer ?? 1),
            ...Object.keys(colors).map(Number)
        );
    });
    const [monitorPaletteOpen, setMonitorPaletteOpen] = useState(false);

    const [activeTab, setActiveTab] = useState<ComposerTab>("lyrics");
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [audioDuration, setAudioDuration] = useState(() => (track.durationMs ?? 0) / 1000);
    const [playbackRate, setPlaybackRate] = useState<PlaybackSpeed>(1);
    const [volume, setVolume] = useState(0.8);
    const [isMuted, setIsMuted] = useState(false);

    const [selectedWord, setSelectedWord] = useState<{ lineIdx: number; wordIdx: number } | null>(
        () => advanceWordCursor(parseLrc(initialLrc), -1, 0)
    );
    const [sessionOffsetMs, setSessionOffsetMs] = useState(0);
    const [pxPerSec, setPxPerSec] = useState(110);
    const [followPlayhead, setFollowPlayhead] = useState(true);
    const [hoverSeekTime, setHoverSeekTime] = useState<{ time: number; ratio: number } | null>(
        null
    );

    const seekBarRef = useRef<HTMLDivElement>(null);
    const isScrubbingRef = useRef(false);
    const timelineScrollRef = useRef<HTMLDivElement>(null);
    const dragStateRef = useRef<{
        lineIdx: number;
        wordIdx: number;
        mode: "move" | "resize-start" | "resize-end";
        startX: number;
        origStart: number;
        origEnd: number;
    } | null>(null);

    const coverSwatches = useMemo(
        () => extractCoverSwatches(track.colorPalette),
        [track.colorPalette]
    );

    const defaultSingerColors = useMemo(() => {
        const p = track.colorPalette;
        const c1 = tintHexWithWhite(p?.lightVibrant || p?.vibrant || "#93c5fd", 0.65);
        const raw2 =
            p?.lightMuted && p.lightMuted.toLowerCase() !== (p?.lightVibrant ?? "").toLowerCase()
                ? p.lightMuted
                : p?.muted || "#fcd34d";
        const c2 = tintHexWithWhite(raw2, 0.72);
        return [c1, c2, "#a5b4fc", "#6ee7b7", "#fda4af", "#f9a8d4"];
    }, [track.colorPalette]);

    const resolveSingerHex = useCallback(
        (singerNum?: number, isGroup?: boolean): string => {
            if (isGroup) return "#fafafa";
            if (!singerNum) return "#e4e4e7";
            return (
                singerColors[singerNum] ||
                defaultSingerColors[(singerNum - 1) % defaultSingerColors.length]
            );
        },
        [singerColors, defaultSingerColors]
    );

    const accentHex = useMemo(
        () =>
            singerColors[1] ||
            tintHexWithWhite(
                track.colorPalette?.lightVibrant || track.colorPalette?.vibrant || "#f59e0b",
                0.75
            ),
        [singerColors, track.colorPalette]
    );

    const totalDurationSec = useMemo(() => {
        const fromTrack = (track.durationMs ?? 0) / 1000;
        const lastLine = lines[lines.length - 1];
        const lastWordEnd =
            lastLine?.words?.[lastLine.words.length - 1]?.end ?? lastLine?.time ?? 0;
        return Math.max(audioDuration, fromTrack, lastWordEnd + 4, 30);
    }, [audioDuration, track.durationMs, lines]);

    const wordStats = useMemo(() => {
        let total = 0;
        let synced = 0;
        for (const line of lines) {
            if (!line.words) continue;
            total += line.words.length;
            for (const w of line.words) {
                if (w.end > w.start) synced++;
            }
        }
        return { total, synced };
    }, [lines]);

    const isModified = useMemo(() => {
        const currentSerialized = serializeEnhancedLrc(lines, singerColors);
        const origSerialized = serializeEnhancedLrc(
            parseLrc(initialLrc),
            parseSingerColors(initialLrc)
        );
        return currentSerialized !== origSerialized;
    }, [lines, singerColors, initialLrc]);

    const activeLineIndex = useMemo(() => {
        return lines.findIndex((line, i) => {
            const nextTime = lines[i + 1]?.time ?? Infinity;
            return currentTime >= line.time && currentTime < nextTime;
        });
    }, [lines, currentTime]);

    const seekTo = useCallback(
        (sec: number) => {
            const clamped = Math.max(0, Math.min(totalDurationSec, sec));
            if (audioRef.current) {
                audioRef.current.currentTime = clamped;
            }
            setCurrentTime(clamped);
        },
        [totalDurationSec]
    );

    const togglePlay = useCallback(() => {
        const audio = audioRef.current;
        if (!audio) return;
        if (isPlaying) {
            audio.pause();
            setIsPlaying(false);
        } else {
            audio.play().catch(() => {});
            setIsPlaying(true);
        }
    }, [isPlaying]);

    const shiftAll = (deltaSec: number) => {
        setSessionOffsetMs((prev) => prev + Math.round(deltaSec * 1000));
        setLines((prev) =>
            prev.map((line) => ({
                ...line,
                time: Math.max(0, line.time + deltaSec),
                words: line.words?.map((word) => ({
                    ...word,
                    start: Math.max(0, word.start + deltaSec),
                    end: Math.max(0, word.end + deltaSec),
                })),
            }))
        );
    };

    const setSinger = (lineIdx: number, singer?: number, isGroup?: boolean) => {
        setLines((prev) =>
            prev.map((line, idx) => (idx === lineIdx ? { ...line, singer, isGroup } : line))
        );
    };

    const setCustomSingerColor = (singerNum: number, hex: string | null) => {
        setSingerColors((prev) => {
            const next = { ...prev };
            if (!hex) {
                delete next[singerNum];
            } else {
                next[singerNum] = hex;
            }
            return next;
        });
    };

    const updateWordTiming = useCallback(
        (lineIdx: number, wordIdx: number, nextStart: number, nextEnd: number) => {
            const clampedStart = Math.max(0, nextStart);
            const clampedEnd = Math.max(clampedStart + 0.03, nextEnd);
            setLines((prev) =>
                prev.map((line, idx) => {
                    if (idx !== lineIdx || !line.words) return line;
                    const updatedWords = line.words.map((w, wIdx) =>
                        wIdx === wordIdx ? { ...w, start: clampedStart, end: clampedEnd } : w
                    );
                    return {
                        ...line,
                        time: updatedWords[0]?.start ?? line.time,
                        words: updatedWords,
                    };
                })
            );
        },
        []
    );

    const nudgeWord = (lineIdx: number, wordIdx: number, deltaSec: number) => {
        const word = lines[lineIdx]?.words?.[wordIdx];
        if (!word) return;
        updateWordTiming(lineIdx, wordIdx, word.start + deltaSec, word.end + deltaSec);
    };

    const stampSelectedWord = useCallback(() => {
        if (!selectedWord) return;
        const { lineIdx, wordIdx } = selectedWord;
        const liveTime = audioRef.current?.currentTime ?? currentTime;
        const word = lines[lineIdx]?.words?.[wordIdx];
        if (!word) return;

        const dur = Math.max(0.15, word.end - word.start || 0.35);
        setLines((prev) =>
            prev.map((line, idx) => {
                if (idx !== lineIdx || !line.words) return line;
                const nextWords = line.words.map((w, wIdx) => {
                    if (wIdx === wordIdx - 1) {
                        return { ...w, end: Math.max(w.start + 0.03, liveTime) };
                    }
                    if (wIdx === wordIdx) {
                        return { ...w, start: liveTime, end: liveTime + dur };
                    }
                    return w;
                });
                return {
                    ...line,
                    time: nextWords[0]?.start ?? line.time,
                    words: nextWords,
                };
            })
        );

        setSelectedWord(advanceWordCursor(lines, lineIdx, wordIdx));
    }, [selectedWord, currentTime, lines]);

    useEffect(() => {
        if (!isPlaying) return;
        let rafId = 0;

        const tick = () => {
            if (audioRef.current && !isScrubbingRef.current) {
                setCurrentTime(audioRef.current.currentTime);
            }
            rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [isPlaying]);

    useEffect(() => {
        const audio = audioRef.current;
        if (!audio) return;
        audio.playbackRate = playbackRate;
        audio.preservesPitch = true;
    }, [playbackRate]);

    useEffect(() => {
        const audio = audioRef.current;
        if (!audio) return;
        audio.volume = Math.pow(volume, 1.5) * 0.2;
        audio.muted = isMuted;
    }, [volume, isMuted]);

    useEffect(() => {
        if (activeTab !== "timeline" || !followPlayhead || !isPlaying) return;
        const el = timelineScrollRef.current;
        if (!el) return;
        const playheadX = currentTime * pxPerSec;
        const viewLeft = el.scrollLeft;
        const viewWidth = el.clientWidth;
        if (playheadX > viewLeft + viewWidth * 0.78 || playheadX < viewLeft) {
            el.scrollLeft = Math.max(0, playheadX - viewWidth * 0.25);
        }
    }, [activeTab, followPlayhead, isPlaying, currentTime, pxPerSec]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
                return;
            }
            if (e.code === "Space") {
                e.preventDefault();
                togglePlay();
            } else if (e.code === "Enter" && activeTab === "tap") {
                e.preventDefault();
                if (!selectedWord) {
                    const first = advanceWordCursor(lines, -1, 0);
                    if (first) setSelectedWord(first);
                } else {
                    stampSelectedWord();
                }
            } else if (e.code === "Backspace" && activeTab === "tap" && selectedWord) {
                e.preventDefault();
                const prev = retreatWordCursor(lines, selectedWord.lineIdx, selectedWord.wordIdx);
                if (prev) setSelectedWord(prev);
            } else if (e.code === "ArrowLeft") {
                e.preventDefault();
                seekTo((audioRef.current?.currentTime ?? currentTime) - (e.shiftKey ? 0.1 : 2));
            } else if (e.code === "ArrowRight") {
                e.preventDefault();
                seekTo((audioRef.current?.currentTime ?? currentTime) + (e.shiftKey ? 0.1 : 2));
            } else if (e.key === "[" && selectedWord) {
                e.preventDefault();
                const w = lines[selectedWord.lineIdx]?.words?.[selectedWord.wordIdx];
                if (w) {
                    const now = audioRef.current?.currentTime ?? currentTime;
                    updateWordTiming(
                        selectedWord.lineIdx,
                        selectedWord.wordIdx,
                        now,
                        Math.max(now + 0.1, w.end)
                    );
                }
            } else if (e.key === "]" && selectedWord) {
                e.preventDefault();
                const w = lines[selectedWord.lineIdx]?.words?.[selectedWord.wordIdx];
                if (w) {
                    const now = audioRef.current?.currentTime ?? currentTime;
                    updateWordTiming(
                        selectedWord.lineIdx,
                        selectedWord.wordIdx,
                        Math.min(w.start, now - 0.05),
                        now
                    );
                }
            } else if (!e.metaKey && !e.ctrlKey && !e.altKey) {
                if (e.key === "1") setActiveTab("lyrics");
                else if (e.key === "2") setActiveTab("tap");
                else if (e.key === "3") setActiveTab("timeline");
                else if (e.key === "4") setActiveTab("preview");
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [
        activeTab,
        currentTime,
        lines,
        seekTo,
        selectedWord,
        stampSelectedWord,
        togglePlay,
        updateWordTiming,
    ]);

    useEffect(() => {
        const handlePointerMove = (e: PointerEvent) => {
            const drag = dragStateRef.current;
            if (!drag) return;
            const deltaSec = (e.clientX - drag.startX) / pxPerSec;
            if (drag.mode === "move") {
                const dur = drag.origEnd - drag.origStart;
                const nextStart = Math.max(0, drag.origStart + deltaSec);
                updateWordTiming(drag.lineIdx, drag.wordIdx, nextStart, nextStart + dur);
            } else if (drag.mode === "resize-start") {
                const nextStart = Math.max(
                    0,
                    Math.min(drag.origEnd - 0.04, drag.origStart + deltaSec)
                );
                updateWordTiming(drag.lineIdx, drag.wordIdx, nextStart, drag.origEnd);
            } else {
                updateWordTiming(
                    drag.lineIdx,
                    drag.wordIdx,
                    drag.origStart,
                    drag.origEnd + deltaSec
                );
            }
        };

        const handlePointerUp = () => {
            dragStateRef.current = null;
        };

        window.addEventListener("pointermove", handlePointerMove);
        window.addEventListener("pointerup", handlePointerUp);
        return () => {
            window.removeEventListener("pointermove", handlePointerMove);
            window.removeEventListener("pointerup", handlePointerUp);
        };
    }, [pxPerSec, updateWordTiming]);

    const seekFromClientX = useCallback(
        (clientX: number) => {
            const bar = seekBarRef.current;
            if (!bar) return;
            const rect = bar.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
            seekTo(ratio * totalDurationSec);
        },
        [seekTo, totalDurationSec]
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
    }, [seekFromClientX]);

    const selectedWordObj: LyricWord | null = selectedWord
        ? lines[selectedWord.lineIdx]?.words?.[selectedWord.wordIdx] ?? null
        : null;

    const progressPercent =
        totalDurationSec > 0 ? Math.min(100, (currentTime / totalDurationSec) * 100) : 0;

    const singerNumbers = useMemo(
        () => Array.from({ length: singerSlots }, (_, i) => i + 1),
        [singerSlots]
    );

    const activeResolvedHex = resolveSingerHex(activeColorSinger);

    const renderVoiceColorCustomizer = () => (
        <div className="space-y-2.5">
            <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                    Voice Colors
                </span>
                {Object.keys(singerColors).length > 0 && (
                    <button
                        type="button"
                        onClick={() => setSingerColors({})}
                        className="font-mono text-[10px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                        Reset Auto
                    </button>
                )}
            </div>

            {/* Singer selector pills + Add Singer */}
            <div className="flex flex-wrap items-center gap-1">
                {singerNumbers.map((num) => {
                    const hex = resolveSingerHex(num);
                    const active = activeColorSinger === num;
                    return (
                        <button
                            key={num}
                            type="button"
                            onClick={() => setActiveColorSinger(num)}
                            className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 font-mono text-[10px] transition-colors cursor-pointer ${
                                active
                                    ? "border-zinc-500 bg-zinc-800 text-zinc-100"
                                    : "border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-zinc-200"
                            }`}
                        >
                            <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: hex }}
                            />
                            V{num}
                        </button>
                    );
                })}
                <button
                    type="button"
                    onClick={() => {
                        const next = singerSlots + 1;
                        setSingerSlots(next);
                        setActiveColorSinger(next);
                    }}
                    title="Add another singer slot"
                    className="inline-flex items-center justify-center rounded border border-zinc-800 bg-[#09090b] p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                >
                    <Plus className="h-3 w-3" />
                </button>
            </div>

            {/* Suggested Cover Swatches */}
            <div className="space-y-1">
                <span className="block font-mono text-[9px] uppercase tracking-wider text-zinc-500">
                    Suggested from Cover
                </span>
                <div className="flex flex-wrap gap-1.5">
                    {coverSwatches.map((swatch) => {
                        const isCurrent =
                            activeResolvedHex.toLowerCase() === swatch.hex.toLowerCase();
                        return (
                            <button
                                key={swatch.hex}
                                type="button"
                                title={`${swatch.label} (${swatch.hex})`}
                                onClick={() => setCustomSingerColor(activeColorSinger, swatch.hex)}
                                style={{ backgroundColor: swatch.hex }}
                                className={`h-5 w-5 rounded border transition-transform cursor-pointer ${
                                    isCurrent
                                        ? "scale-110 border-white ring-1 ring-white"
                                        : "border-black/40 hover:scale-105"
                                }`}
                            />
                        );
                    })}
                </div>
            </div>

            {/* Custom Color Picker + Hex Input */}
            <div className="flex items-center gap-2 pt-0.5">
                <label className="relative flex h-7 w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded border border-zinc-700 bg-[#09090b]">
                    <span
                        className="h-full w-full"
                        style={{ backgroundColor: activeResolvedHex }}
                    />
                    <input
                        type="color"
                        value={
                            /^#[0-9a-f]{6}$/i.test(activeResolvedHex)
                                ? activeResolvedHex
                                : "#e4e4e7"
                        }
                        onChange={(e) => setCustomSingerColor(activeColorSinger, e.target.value)}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                    />
                </label>
                <input
                    type="text"
                    value={singerColors[activeColorSinger] ?? activeResolvedHex}
                    onChange={(e) => {
                        const v = e.target.value;
                        if (/^#[0-9a-f]{0,6}$/i.test(v)) {
                            setCustomSingerColor(activeColorSinger, v);
                        }
                    }}
                    placeholder="#rrggbb"
                    className="h-7 min-w-0 flex-1 rounded border border-zinc-800 bg-[#09090b] px-2 font-mono text-[11px] uppercase text-zinc-200 focus:border-zinc-600"
                />
                {singerColors[activeColorSinger] && (
                    <button
                        type="button"
                        onClick={() => setCustomSingerColor(activeColorSinger, null)}
                        className="h-7 rounded border border-zinc-800 bg-zinc-900 px-2 font-mono text-[10px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                    >
                        Auto
                    </button>
                )}
            </div>
        </div>
    );

    return (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#09090b] text-zinc-100 select-none">
            <audio
                ref={audioRef}
                onLoadedMetadata={(e) => {
                    if (
                        Number.isFinite(e.currentTarget.duration) &&
                        e.currentTarget.duration > 0
                    ) {
                        setAudioDuration(e.currentTarget.duration);
                    }
                }}
                onEnded={() => setIsPlaying(false)}
            />

            {/* ── TOP STUDIO CHROME ── */}
            <header className="h-12 shrink-0 border-b border-zinc-800/80 bg-[#0c0c0e] px-4 flex items-center justify-between gap-4">
                {/* Left: Track identity & sync telemetry */}
                <div className="flex items-center gap-3 min-w-0">
                    {track.coverUrl ? (
                        <img
                            src={track.coverUrl}
                            alt=""
                            className="h-7 w-7 shrink-0 rounded border border-zinc-800 object-cover bg-zinc-900"
                        />
                    ) : (
                        <div className="h-7 w-7 shrink-0 rounded border border-zinc-800 bg-zinc-900" />
                    )}
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                                Composer
                            </span>
                            <span className="text-zinc-700">/</span>
                            <h2 className="truncate text-xs font-semibold text-zinc-100">
                                {track.title}
                            </h2>
                            {isModified && (
                                <span className="rounded border border-amber-800/60 bg-amber-950/40 px-1.5 py-px font-mono text-[9px] uppercase tracking-wider text-amber-300">
                                    Modified
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                            <span className="truncate">{track.artist || "Unknown Artist"}</span>
                            <span>·</span>
                            <span className="font-mono text-[10px] tabular-nums text-zinc-400">
                                {wordStats.synced}/{wordStats.total} tokens
                            </span>
                        </div>
                    </div>
                </div>

                {/* Center: Workstation Mode Tabs */}
                <nav aria-label="Composer modes" className="flex h-full items-stretch gap-1">
                    {(
                        [
                            { id: "lyrics", code: "01", label: "Cue Sheet", icon: ListMusic },
                            { id: "tap", code: "02", label: "Tap Sync", icon: Sparkles },
                            {
                                id: "timeline",
                                code: "03",
                                label: "Timeline",
                                icon: SlidersHorizontal,
                            },
                            { id: "preview", code: "04", label: "Monitor", icon: Eye },
                        ] as const
                    ).map(({ id, code, label, icon: Icon }) => {
                        const active = activeTab === id;
                        return (
                            <button
                                key={id}
                                type="button"
                                onClick={() => {
                                    setActiveTab(id);
                                    if (id === "tap" && !selectedWord) {
                                        const first = advanceWordCursor(lines, -1, 0);
                                        if (first) setSelectedWord(first);
                                    }
                                }}
                                className={`relative flex items-center gap-2 px-3 text-xs font-medium transition-colors cursor-pointer ${
                                    active ? "text-zinc-100" : "text-zinc-500 hover:text-zinc-300"
                                }`}
                            >
                                <span className="font-mono text-[10px] text-zinc-600">{code}</span>
                                <Icon className="h-3.5 w-3.5" />
                                <span>{label}</span>
                                {active && (
                                    <span
                                        className="absolute right-0 bottom-0 left-0 h-0.5"
                                        style={{ backgroundColor: accentHex }}
                                    />
                                )}
                            </button>
                        );
                    })}
                </nav>

                {/* Right: Global Offset & Commit Actions */}
                <div className="flex items-center gap-2.5">
                    <div className="hidden xl:flex items-center rounded-md border border-zinc-800 bg-[#09090b] px-1.5 py-0.5">
                        <span className="px-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                            Offset{" "}
                            {sessionOffsetMs !== 0 && (
                                <span className="text-zinc-300">
                                    (
                                    {sessionOffsetMs > 0
                                        ? `+${sessionOffsetMs}`
                                        : sessionOffsetMs}
                                    ms)
                                </span>
                            )}
                        </span>
                        {[-0.1, -0.05, 0.05, 0.1].map((delta) => (
                            <button
                                key={delta}
                                type="button"
                                onClick={() => shiftAll(delta)}
                                className="rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                            >
                                {delta > 0 ? `+${delta * 1000}` : `${delta * 1000}`}
                            </button>
                        ))}
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900/80 px-3 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                    >
                        <X className="h-3.5 w-3.5" />
                        Discard
                    </button>
                    <button
                        type="button"
                        onClick={() => onApply(serializeEnhancedLrc(lines, singerColors))}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-100 px-3.5 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
                    >
                        <Check className="h-3.5 w-3.5" />
                        Apply LRC
                    </button>
                </div>
            </header>

            {/* ── WORKSPACE BODY ── */}
            <div className="flex-1 min-h-0 flex overflow-hidden">
                {/* 01: CUE SHEET + INSPECTOR & VOICE PALETTE */}
                {activeTab === "lyrics" && (
                    <>
                        <div className="studio-scroll flex-1 overflow-y-auto divide-y divide-zinc-800/60">
                            {lines.length === 0 ? (
                                <div className="py-24 text-center text-xs text-zinc-500">
                                    No synced lines found. Paste base LRC timestamps in Tracks
                                    Studio first.
                                </div>
                            ) : (
                                lines.map((line, lineIdx) => {
                                    const isLineActive = lineIdx === activeLineIndex;
                                    const voiceColor = resolveSingerHex(line.singer, line.isGroup);

                                    return (
                                        <div
                                            key={`${line.time}-${lineIdx}`}
                                            className={`grid grid-cols-[52px_92px_auto_1fr] items-start gap-3 px-4 py-2.5 transition-colors ${
                                                isLineActive ? "bg-zinc-900/70" : "hover:bg-zinc-950"
                                            }`}
                                        >
                                            {/* Index */}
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

                                            {/* Line In-Point */}
                                            <button
                                                type="button"
                                                onClick={() => seekTo(line.time)}
                                                title="Jump to line start"
                                                className="mt-0.5 inline-flex items-center justify-center rounded border border-zinc-800 bg-[#0c0c0e] px-2 py-1 font-mono text-[11px] tabular-nums text-zinc-300 hover:border-zinc-600 hover:text-white cursor-pointer"
                                            >
                                                {formatLrcTimestamp(line.time)}
                                            </button>

                                            {/* Dynamic Voice assignment */}
                                            <div className="mt-0.5 inline-flex flex-wrap items-center rounded border border-zinc-800/90 bg-[#0c0c0e] p-0.5 w-fit">
                                                <button
                                                    type="button"
                                                    onClick={() => setSinger(lineIdx, undefined, false)}
                                                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] cursor-pointer ${
                                                        line.singer === undefined && !line.isGroup
                                                            ? "bg-zinc-800 text-zinc-100"
                                                            : "text-zinc-500 hover:text-zinc-300"
                                                    }`}
                                                >
                                                    —
                                                </button>
                                                {singerNumbers.map((num) => {
                                                    const selected =
                                                        line.singer === num && !line.isGroup;
                                                    return (
                                                        <button
                                                            key={num}
                                                            type="button"
                                                            onClick={() =>
                                                                setSinger(lineIdx, num, false)
                                                            }
                                                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] cursor-pointer ${
                                                                selected
                                                                    ? "bg-zinc-800 font-semibold"
                                                                    : "text-zinc-500 hover:text-zinc-300"
                                                            }`}
                                                            style={
                                                                selected
                                                                    ? {
                                                                          color: resolveSingerHex(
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
                                                    onClick={() => setSinger(lineIdx, undefined, true)}
                                                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] cursor-pointer ${
                                                        line.isGroup
                                                            ? "bg-zinc-200 text-zinc-950 font-semibold"
                                                            : "text-zinc-500 hover:text-zinc-300"
                                                    }`}
                                                >
                                                    ALL
                                                </button>
                                            </div>

                                            {/* Word tokens */}
                                            {line.words && line.words.length > 0 ? (
                                                <div className="flex flex-wrap gap-1.5">
                                                    {line.words.map((word, wordIdx) => {
                                                        const isWordActive =
                                                            currentTime >= word.start &&
                                                            currentTime < word.end;
                                                        const isSelected =
                                                            selectedWord?.lineIdx === lineIdx &&
                                                            selectedWord?.wordIdx === wordIdx;

                                                        return (
                                                            <button
                                                                key={`${word.start}-${wordIdx}`}
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedWord({
                                                                        lineIdx,
                                                                        wordIdx,
                                                                    });
                                                                    seekTo(word.start);
                                                                }}
                                                                style={
                                                                    isSelected
                                                                        ? { borderColor: voiceColor }
                                                                        : isWordActive
                                                                          ? {
                                                                                borderColor:
                                                                                    voiceColor,
                                                                            }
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

                        {/* Right Dock: Token Inspector + Voice Colors */}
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
                                                    L{selectedWord.lineIdx + 1} · W
                                                    {selectedWord.wordIdx + 1}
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
                                                        (selectedWordObj.end -
                                                            selectedWordObj.start) *
                                                            1000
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
                                                            nudgeWord(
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
                                                    updateWordTiming(
                                                        selectedWord.lineIdx,
                                                        selectedWord.wordIdx,
                                                        currentTime,
                                                        Math.max(
                                                            currentTime + 0.1,
                                                            selectedWordObj.end
                                                        )
                                                    )
                                                }
                                                className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-[11px] text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                                            >
                                                Set In [
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    updateWordTiming(
                                                        selectedWord.lineIdx,
                                                        selectedWord.wordIdx,
                                                        Math.min(
                                                            selectedWordObj.start,
                                                            currentTime - 0.04
                                                        ),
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
                                                        setSelectedWord(prev);
                                                        const w =
                                                            lines[prev.lineIdx]?.words?.[
                                                                prev.wordIdx
                                                            ];
                                                        if (w) seekTo(w.start);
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
                                                        setSelectedWord(next);
                                                        const w =
                                                            lines[next.lineIdx]?.words?.[
                                                                next.wordIdx
                                                            ];
                                                        if (w) seekTo(w.start);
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

                                <div className="border-t border-zinc-800/80 pt-4">
                                    {renderVoiceColorCustomizer()}
                                </div>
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
                    </>
                )}

                {/* 02: TAP SYNC TELEPROMPTER */}
                {activeTab === "tap" && (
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
                                    {selectedWord.lineIdx > 0
                                        ? lines[selectedWord.lineIdx - 1].text
                                        : ""}
                                </p>

                                <div className="rounded-xl border border-zinc-800 bg-[#0c0c0e] px-10 py-12">
                                    <div className="mb-4 font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                                        Line{" "}
                                        {(selectedWord.lineIdx + 1).toString().padStart(2, "0")} /{" "}
                                        {lines.length.toString().padStart(2, "0")}
                                    </div>
                                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                                        {(lines[selectedWord.lineIdx].words ?? []).map(
                                            (w, wIdx) => {
                                                const isDone = wIdx < selectedWord.wordIdx;
                                                const isTarget = wIdx === selectedWord.wordIdx;
                                                return (
                                                    <button
                                                        key={wIdx}
                                                        type="button"
                                                        onClick={() =>
                                                            setSelectedWord({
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
                                            }
                                        )}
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
                                <p className="text-sm font-medium text-zinc-200">
                                    End of cue sheet reached.
                                </p>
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
                                        setSelectedWord(first);
                                        seekTo(0);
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
                                    if (prev) setSelectedWord(prev);
                                }}
                                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-800 bg-[#0c0c0e] px-4 text-xs font-medium text-zinc-300 hover:bg-zinc-900 disabled:opacity-40 cursor-pointer"
                            >
                                Step Back
                            </button>
                            <button
                                type="button"
                                disabled={!selectedWord}
                                onClick={stampSelectedWord}
                                className="inline-flex h-9 items-center gap-2 rounded-md bg-zinc-100 px-6 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40 cursor-pointer"
                            >
                                Stamp Word (Enter)
                            </button>
                        </div>
                    </div>
                )}

                {/* 03: NLE TIMELINE */}
                {activeTab === "timeline" && (
                    <div className="flex flex-1 flex-col overflow-hidden">
                        <div className="h-9 shrink-0 flex items-center justify-between border-b border-zinc-800/80 bg-[#0c0c0e] px-4">
                            <div className="flex items-center gap-4 text-[11px] text-zinc-400">
                                <span>Drag body to move · Drag left/right edges to trim</span>
                                <label className="inline-flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={followPlayhead}
                                        onChange={(e) => setFollowPlayhead(e.target.checked)}
                                        className="rounded border-zinc-700 bg-zinc-900"
                                    />
                                    Follow Playhead
                                </label>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="font-mono text-[10px] uppercase text-zinc-500">
                                    Zoom
                                </span>
                                <CustomSlider
                                    ariaLabel="Timeline zoom"
                                    min={50}
                                    max={280}
                                    step={10}
                                    value={pxPerSec}
                                    onChange={setPxPerSec}
                                    size="sm"
                                    className="w-24"
                                    ringClassName="ring-[#0c0c0e]"
                                />
                                <span className="w-14 text-right font-mono text-[11px] tabular-nums text-zinc-300">
                                    {pxPerSec}px/s
                                </span>
                            </div>
                        </div>

                        <div
                            ref={timelineScrollRef}
                            className="studio-scroll relative flex-1 overflow-auto bg-[#09090b]"
                        >
                            <div
                                className="relative min-h-full"
                                style={{
                                    width: `${Math.ceil(totalDurationSec * pxPerSec) + 120}px`,
                                }}
                            >
                                <div
                                    onPointerDown={(e) => {
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        seekTo((e.clientX - rect.left - 112) / pxPerSec);
                                    }}
                                    className="sticky top-0 z-20 flex h-7 cursor-pointer items-end border-b border-zinc-800 bg-[#0c0c0e]"
                                >
                                    <div className="sticky left-0 z-30 h-full w-28 shrink-0 border-r border-zinc-800 bg-[#0c0c0e] px-2.5 flex items-center font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                        Track / Time
                                    </div>
                                    <div className="relative flex-1 h-full">
                                        {Array.from(
                                            { length: Math.ceil(totalDurationSec) + 1 },
                                            (_, sec) => (
                                                <div
                                                    key={sec}
                                                    style={{ left: `${sec * pxPerSec}px` }}
                                                    className="absolute bottom-0 h-3.5 border-l border-zinc-800 pl-1 font-mono text-[9px] tabular-nums text-zinc-500"
                                                >
                                                    {sec % 2 === 0 ? formatDurationShort(sec) : ""}
                                                </div>
                                            )
                                        )}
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
                                                    lineIdx === activeLineIndex
                                                        ? "bg-zinc-900/40"
                                                        : ""
                                                }`}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => seekTo(line.time)}
                                                    className="sticky left-0 z-10 w-28 shrink-0 border-r border-zinc-800/80 bg-[#0c0c0e] px-2.5 flex flex-col justify-center text-left hover:bg-zinc-900 cursor-pointer"
                                                >
                                                    <div className="flex items-center justify-between w-full">
                                                        <span className="font-mono text-[10px] tabular-nums text-zinc-400">
                                                            L
                                                            {(lineIdx + 1)
                                                                .toString()
                                                                .padStart(2, "0")}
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
                                                        const width = Math.max(
                                                            16,
                                                            (w.end - w.start) * pxPerSec
                                                        );
                                                        const isSelected =
                                                            selectedWord?.lineIdx === lineIdx &&
                                                            selectedWord?.wordIdx === idx;

                                                        return (
                                                            <div
                                                                key={idx}
                                                                onPointerDown={(e) => {
                                                                    e.stopPropagation();
                                                                    setSelectedWord({
                                                                        lineIdx,
                                                                        wordIdx: idx,
                                                                    });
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
                                                                        setSelectedWord({
                                                                            lineIdx,
                                                                            wordIdx: idx,
                                                                        });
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
                                                                <span className="truncate">
                                                                    {w.text}
                                                                </span>
                                                                <div
                                                                    onPointerDown={(e) => {
                                                                        e.stopPropagation();
                                                                        setSelectedWord({
                                                                            lineIdx,
                                                                            wordIdx: idx,
                                                                        });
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
                                                        const width = Math.max(
                                                            16,
                                                            (w.end - w.start) * pxPerSec
                                                        );
                                                        return (
                                                            <div
                                                                key={idx}
                                                                onPointerDown={(e) => {
                                                                    e.stopPropagation();
                                                                    setSelectedWord({
                                                                        lineIdx,
                                                                        wordIdx: idx,
                                                                    });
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
                                                                }}
                                                                className="absolute bottom-1 flex h-5 cursor-grab items-center overflow-hidden rounded border border-dashed border-zinc-700 bg-zinc-950 px-1.5 text-[10px] italic text-zinc-400"
                                                            >
                                                                <span className="truncate">
                                                                    {w.text}
                                                                </span>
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
                )}

                {/* 04: EXACT MATIFY APP MONITOR (No cover sidebar, authentic Kawarp shader + word sweep) */}
                {activeTab === "preview" && (
                    <div className="relative flex flex-1 h-full overflow-hidden">
                        <LyricsStage
                            lines={lines}
                            currentTime={currentTime}
                            duration={totalDurationSec}
                            isPlaying={isPlaying}
                            onSeek={seekTo}
                            coverUrl={track.coverUrl}
                            motionCoverUrl={track.motion_cover_url}
                            colorPalette={track.colorPalette}
                            singerColors={singerColors}
                            trackTitle={track.title}
                            trackArtist={track.artist}
                            audioElement={audioRef.current}
                        />

                        {/* Floating Studio Color Tweaker on Monitor */}
                        <div className="absolute top-4 right-4 z-20 flex flex-col items-end gap-2">
                            <button
                                type="button"
                                onClick={() => setMonitorPaletteOpen((o) => !o)}
                                className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-zinc-950/85 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-900 cursor-pointer"
                            >
                                <Palette className="h-3.5 w-3.5" />
                                Voice Colors
                            </button>
                            {monitorPaletteOpen && (
                                <div className="w-72 rounded-lg border border-zinc-800 bg-[#0c0c0e]/95 p-3.5 shadow-2xl">
                                    {renderVoiceColorCustomizer()}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* ── BOTTOM PLAYER TRANSPORT DECK ── */}
            <footer className="shrink-0 border-t border-zinc-800/90 bg-[#0c0c0e]">
                <div
                    ref={seekBarRef}
                    onPointerDown={(e) => {
                        isScrubbingRef.current = true;
                        seekFromClientX(e.clientX);
                    }}
                    onPointerMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = Math.max(
                            0,
                            Math.min(1, (e.clientX - rect.left) / rect.width)
                        );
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
                            onClick={() => seekTo(0)}
                            title="Jump to 0:00"
                            className="rounded-md p-2 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 cursor-pointer"
                        >
                            <SkipBack className="h-4 w-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => seekTo(currentTime - 5)}
                            className="rounded-md border border-zinc-800/80 bg-[#09090b] px-2 py-1 font-mono text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                        >
                            -5s
                        </button>
                        <button
                            type="button"
                            onClick={() => seekTo(currentTime - 0.5)}
                            className="rounded-md border border-zinc-800/80 bg-[#09090b] px-2 py-1 font-mono text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                        >
                            -0.5s
                        </button>

                        <button
                            type="button"
                            onClick={togglePlay}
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
                            onClick={() => seekTo(currentTime + 0.5)}
                            className="rounded-md border border-zinc-800/80 bg-[#09090b] px-2 py-1 font-mono text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                        >
                            +0.5s
                        </button>
                        <button
                            type="button"
                            onClick={() => seekTo(currentTime + 5)}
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
                                        onClick={() => setPlaybackRate(rate)}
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
                                onClick={() => setIsMuted((m) => !m)}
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
                                onChange={(val) => {
                                    setVolume(val);
                                    if (val > 0 && isMuted) setIsMuted(false);
                                }}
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
        </div>
    );
}

export default LyricsComposer;
