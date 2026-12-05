import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LyricLine, LyricWord, Track } from "@matify/types";
import { extractCoverSwatches, LyricsStage, tintHexWithWhite } from "@matify/media";
import { Palette } from "lucide-react";
import { parseLrc, parseSingerColors, serializeEnhancedLrc } from "../utils/lyricsCodec.ts";
import {
    advanceWordCursor,
    buildDefaultSingerColors,
    retreatWordCursor,
    type ComposerTab,
    type TimelineDragState,
    type WordCursor,
} from "./composer/composerUtils.ts";
import { useComposerPlayback } from "./composer/useComposerPlayback.ts";
import { ComposerHeader } from "./composer/ComposerHeader.tsx";
import { VoiceColorPicker } from "./composer/VoiceColorPicker.tsx";
import { CueSheetTab } from "./composer/CueSheetTab.tsx";
import { TapSyncTab } from "./composer/TapSyncTab.tsx";
import { TimelineTab } from "./composer/TimelineTab.tsx";
import { ComposerTransportDeck } from "./composer/ComposerTransportDeck.tsx";

interface LyricsComposerProps {
    track: Track;
    initialLrc: string;
    onApply: (newLrc: string) => void;
    onClose: () => void;
}

function LyricsComposer({ track, initialLrc, onApply, onClose }: LyricsComposerProps) {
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
    const [selectedWord, setSelectedWord] = useState<WordCursor | null>(() =>
        advanceWordCursor(parseLrc(initialLrc), -1, 0)
    );
    const [sessionOffsetMs, setSessionOffsetMs] = useState(0);
    const [pxPerSec, setPxPerSec] = useState(110);
    const [followPlayhead, setFollowPlayhead] = useState(true);

    const timelineScrollRef = useRef<HTMLDivElement>(null);
    const dragStateRef = useRef<TimelineDragState | null>(null);

    const totalDurationSec = useMemo(() => {
        const fromTrack = (track.durationMs ?? 0) / 1000;
        const lastLine = lines[lines.length - 1];
        const lastWordEnd =
            lastLine?.words?.[lastLine.words.length - 1]?.end ?? lastLine?.time ?? 0;
        return Math.max(fromTrack, lastWordEnd + 4, 30);
    }, [track.durationMs, lines]);

    const {
        audioRef,
        isPlaying,
        setIsPlaying,
        currentTime,
        audioDuration,
        setAudioDuration,
        playbackRate,
        setPlaybackRate,
        volume,
        setVolume,
        isMuted,
        setIsMuted,
        isScrubbingRef,
        seekTo,
        togglePlay,
    } = useComposerPlayback({
        manifestUrl: track.hlsManifestUrl,
        initialDurationSec: (track.durationMs ?? 0) / 1000,
        totalDurationSec,
    });

    const effectiveDurationSec = Math.max(audioDuration, totalDurationSec);

    const coverSwatches = useMemo(
        () => extractCoverSwatches(track.colorPalette),
        [track.colorPalette]
    );
    const defaultSingerColors = useMemo(
        () => buildDefaultSingerColors(track.colorPalette),
        [track.colorPalette]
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

    const isModified = useMemo(
        () =>
            serializeEnhancedLrc(lines, singerColors) !==
            serializeEnhancedLrc(parseLrc(initialLrc), parseSingerColors(initialLrc)),
        [lines, singerColors, initialLrc]
    );

    const activeLineIndex = useMemo(
        () =>
            lines.findIndex((line, i) => {
                const nextTime = lines[i + 1]?.time ?? Infinity;
                return currentTime >= line.time && currentTime < nextTime;
            }),
        [lines, currentTime]
    );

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
            if (!hex) delete next[singerNum];
            else next[singerNum] = hex;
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
                    return { ...line, time: updatedWords[0]?.start ?? line.time, words: updatedWords };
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
                    if (wIdx === wordIdx - 1) return { ...w, end: Math.max(w.start + 0.03, liveTime) };
                    if (wIdx === wordIdx) return { ...w, start: liveTime, end: liveTime + dur };
                    return w;
                });
                return { ...line, time: nextWords[0]?.start ?? line.time, words: nextWords };
            })
        );
        setSelectedWord(advanceWordCursor(lines, lineIdx, wordIdx));
    }, [audioRef, selectedWord, currentTime, lines]);

    useEffect(() => {
        if (activeTab !== "timeline" || !followPlayhead || !isPlaying) return;
        const el = timelineScrollRef.current;
        if (!el) return;
        const playheadX = currentTime * pxPerSec;
        if (playheadX > el.scrollLeft + el.clientWidth * 0.78 || playheadX < el.scrollLeft) {
            el.scrollLeft = Math.max(0, playheadX - el.clientWidth * 0.25);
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
        audioRef,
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
                updateWordTiming(drag.lineIdx, drag.wordIdx, drag.origStart, drag.origEnd + deltaSec);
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

    const selectedWordObj: LyricWord | null = selectedWord
        ? lines[selectedWord.lineIdx]?.words?.[selectedWord.wordIdx] ?? null
        : null;

    const singerNumbers = useMemo(
        () => Array.from({ length: singerSlots }, (_, i) => i + 1),
        [singerSlots]
    );

    const voiceColorPicker = (
        <VoiceColorPicker
            singerNumbers={singerNumbers}
            activeColorSinger={activeColorSinger}
            onSelectSinger={setActiveColorSinger}
            onAddSinger={() => {
                const next = singerSlots + 1;
                setSingerSlots(next);
                setActiveColorSinger(next);
            }}
            singerColors={singerColors}
            defaultColors={defaultSingerColors}
            coverSwatches={coverSwatches}
            onChangeColor={setCustomSingerColor}
            onResetAll={() => setSingerColors({})}
        />
    );

    return (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#09090b] text-zinc-100 select-none">
            <audio
                ref={audioRef}
                onLoadedMetadata={(e) => {
                    if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                        setAudioDuration(e.currentTarget.duration);
                    }
                }}
                onEnded={() => setIsPlaying(false)}
            />

            <ComposerHeader
                track={track}
                isModified={isModified}
                syncedCount={wordStats.synced}
                totalCount={wordStats.total}
                activeTab={activeTab}
                sessionOffsetMs={sessionOffsetMs}
                accentHex={accentHex}
                onSelectTab={(tab) => {
                    setActiveTab(tab);
                    if (tab === "tap" && !selectedWord) {
                        const first = advanceWordCursor(lines, -1, 0);
                        if (first) setSelectedWord(first);
                    }
                }}
                onShiftAll={shiftAll}
                onClose={onClose}
                onApply={() => onApply(serializeEnhancedLrc(lines, singerColors))}
            />

            <div className="flex-1 min-h-0 flex overflow-hidden">
                {activeTab === "lyrics" && (
                    <CueSheetTab
                        lines={lines}
                        activeLineIndex={activeLineIndex}
                        currentTime={currentTime}
                        selectedWord={selectedWord}
                        selectedWordObj={selectedWordObj}
                        singerNumbers={singerNumbers}
                        singerColors={singerColors}
                        defaultColors={defaultSingerColors}
                        accentHex={accentHex}
                        onSelectWord={setSelectedWord}
                        onSeek={seekTo}
                        onSetSinger={setSinger}
                        onNudgeWord={nudgeWord}
                        onUpdateWordTiming={updateWordTiming}
                        colorPickerSlot={voiceColorPicker}
                    />
                )}

                {activeTab === "tap" && (
                    <TapSyncTab
                        lines={lines}
                        selectedWord={selectedWord}
                        accentHex={accentHex}
                        onSelectWord={setSelectedWord}
                        onSeek={seekTo}
                        onStampWord={stampSelectedWord}
                    />
                )}

                {activeTab === "timeline" && (
                    <TimelineTab
                        lines={lines}
                        activeLineIndex={activeLineIndex}
                        currentTime={currentTime}
                        totalDurationSec={effectiveDurationSec}
                        pxPerSec={pxPerSec}
                        onChangeZoom={setPxPerSec}
                        followPlayhead={followPlayhead}
                        onToggleFollow={setFollowPlayhead}
                        selectedWord={selectedWord}
                        onSelectWord={setSelectedWord}
                        singerColors={singerColors}
                        defaultColors={defaultSingerColors}
                        accentHex={accentHex}
                        onSeek={seekTo}
                        timelineScrollRef={timelineScrollRef}
                        dragStateRef={dragStateRef}
                    />
                )}

                {activeTab === "preview" && (
                    <div className="relative flex flex-1 h-full overflow-hidden">
                        <LyricsStage
                            lines={lines}
                            currentTime={currentTime}
                            duration={effectiveDurationSec}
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
                                    {voiceColorPicker}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <ComposerTransportDeck
                lines={lines}
                activeLineIndex={activeLineIndex}
                currentTime={currentTime}
                totalDurationSec={effectiveDurationSec}
                isPlaying={isPlaying}
                playbackRate={playbackRate}
                volume={volume}
                isMuted={isMuted}
                accentHex={accentHex}
                isScrubbingRef={isScrubbingRef}
                onTogglePlay={togglePlay}
                onSeek={seekTo}
                onChangePlaybackRate={setPlaybackRate}
                onChangeVolume={(val) => {
                    setVolume(val);
                    if (val > 0 && isMuted) setIsMuted(false);
                }}
                onToggleMute={() => setIsMuted((m) => !m)}
            />
        </div>
    );
}

export default LyricsComposer;
