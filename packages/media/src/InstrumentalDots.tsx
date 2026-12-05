import { useEffect, useRef } from "react";

export interface InstrumentalDotsProps {
    startTime: number;
    endTime: number;
    currentTime: number;
    isActive: boolean;
    isPlaying: boolean;
    audioElement?: HTMLAudioElement | null;
}

function clamp01(v: number): number {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function InstrumentalDots({
    startTime,
    endTime,
    currentTime,
    isActive,
    isPlaying,
    audioElement,
}: InstrumentalDotsProps) {
    const dotRefs = useRef<(HTMLDivElement | null)[]>([]);
    const anchorRef = useRef({ time: currentTime, perf: performance.now() });

    useEffect(() => {
        anchorRef.current = { time: currentTime, perf: performance.now() };
    }, [currentTime, isPlaying]);

    useEffect(() => {
        const duration = Math.max(0.1, endTime - startTime);

        const applyDots = (time: number) => {
            const progress = clamp01((time - startTime) / duration);
            const centers = [0.22, 0.5, 0.78];
            const radius = 0.28;

            for (let dotIndex = 0; dotIndex < 3; dotIndex++) {
                const el = dotRefs.current[dotIndex];
                if (!el) continue;

                const dist = Math.abs(progress - centers[dotIndex]);
                const raw = clamp01(1 - dist / radius);
                const intensity = raw * raw * (3 - 2 * raw);

                const opacity = 0.28 + intensity * 0.72;
                const scale = 0.86 + intensity * 0.34;
                el.style.opacity = opacity.toFixed(3);
                el.style.transform = `scale(${scale.toFixed(4)})`;
            }
        };

        const getLiveTime = (): number => {
            const targetAudio = audioElement ?? document.querySelector("audio");
            if (targetAudio && !Number.isNaN(targetAudio.currentTime)) {
                return targetAudio.currentTime;
            }
            const elapsed = isPlaying ? (performance.now() - anchorRef.current.perf) / 1000 : 0;
            return anchorRef.current.time + elapsed;
        };

        applyDots(getLiveTime());

        if (!isActive || !isPlaying) return;

        let rafId = 0;
        const tick = () => {
            applyDots(getLiveTime());
            rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [startTime, endTime, isActive, isPlaying, audioElement]);

    return (
        <div className="flex gap-3.5 px-3 py-3 items-center">
            {[0, 1, 2].map((dotIndex) => (
                <div
                    key={dotIndex}
                    ref={(el) => {
                        dotRefs.current[dotIndex] = el;
                    }}
                    className="size-4 bg-white rounded-full will-change-transform"
                    style={{
                        opacity: 0.28,
                        transform: "scale(0.86)",
                    }}
                />
            ))}
        </div>
    );
}
