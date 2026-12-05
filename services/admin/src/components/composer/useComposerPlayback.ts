import { useCallback, useEffect, useRef, useState } from "react";
import { useHlsAudio } from "@matify/media";
import type { PlaybackSpeed } from "./composerUtils.ts";

interface UseComposerPlaybackOptions {
    manifestUrl: string;
    initialDurationSec: number;
    totalDurationSec: number;
}

export function useComposerPlayback({
    manifestUrl,
    initialDurationSec,
    totalDurationSec,
}: UseComposerPlaybackOptions) {
    const audioRef = useRef<HTMLAudioElement>(null);
    useHlsAudio(audioRef, manifestUrl);

    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [audioDuration, setAudioDuration] = useState(initialDurationSec);
    const [playbackRate, setPlaybackRate] = useState<PlaybackSpeed>(1);
    const [volume, setVolume] = useState(0.8);
    const [isMuted, setIsMuted] = useState(false);
    const isScrubbingRef = useRef(false);

    const seekTo = useCallback(
        (sec: number) => {
            const clamped = Math.max(0, Math.min(totalDurationSec, sec));
            if (audioRef.current) audioRef.current.currentTime = clamped;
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

    return {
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
    };
}
