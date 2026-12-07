import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@matify/media";
import { getAudioAnalyser } from "../../utils/audioAnalyserBridge.ts";

interface AudioSpectrumGlowProps {
    isPlaying: boolean;
    accentColor?: string | null;
}

const BAND_COUNT = 28;

function hexToRgb(hex: string): [number, number, number] {
    const clean = hex.replace("#", "").trim();
    const norm =
        clean.length === 3
            ? clean
                  .split("")
                  .map((c) => c + c)
                  .join("")
            : clean.slice(0, 6);
    if (!/^[0-9a-f]{6}$/i.test(norm)) return [16, 185, 129];
    return [
        Number.parseInt(norm.slice(0, 2), 16),
        Number.parseInt(norm.slice(2, 4), 16),
        Number.parseInt(norm.slice(4, 6), 16),
    ];
}

/**
 * Smooth gradient spectrogram rendered behind the frosted PlayerBar glass.
 */
export function AudioSpectrumGlow({ isPlaying, accentColor }: AudioSpectrumGlowProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const reducedMotion = usePrefersReducedMotion();
    const smoothedRef = useRef<Float32Array>(new Float32Array(BAND_COUNT));
    const currentRgbRef = useRef<[number, number, number]>(hexToRgb(accentColor || "#10b981"));
    const targetRgbRef = useRef<[number, number, number]>(hexToRgb(accentColor || "#10b981"));

    useEffect(() => {
        targetRgbRef.current = hexToRgb(accentColor || "#10b981");
    }, [accentColor]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const resize = () => {
            const rect = canvas.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            canvas.width = Math.max(1, Math.floor(rect.width * dpr));
            canvas.height = Math.max(1, Math.floor(rect.height * dpr));
        };
        resize();
        window.addEventListener("resize", resize);

        let freqData: Uint8Array<ArrayBuffer> | null = null;
        let localMax = 0.25;
        let rafId = 0;

        const drawFrame = () => {
            const analyser = getAudioAnalyser();
            const w = canvas.width;
            const h = canvas.height;
            ctx.clearRect(0, 0, w, h);

            const smoothed = smoothedRef.current;
            let anyEnergy = false;
            let framePeak = 0;

            if (isPlaying && !reducedMotion && analyser) {
                if (!freqData || freqData.length !== analyser.frequencyBinCount) {
                    freqData = new Uint8Array(analyser.frequencyBinCount);
                }
                analyser.getByteFrequencyData(freqData);

                // Focus on musical range (bins 0..48 out of 128)
                const usableBins = Math.min(48, freqData.length);
                for (let i = 0; i < BAND_COUNT; i++) {
                    const binIdx = Math.floor((i / BAND_COUNT) * usableBins);
                    const prevRaw = (freqData[Math.max(0, binIdx - 1)] ?? 0) / 255;
                    const currRaw = (freqData[binIdx] ?? 0) / 255;
                    const nextRaw = (freqData[Math.min(usableBins - 1, binIdx + 1)] ?? 0) / 255;
                    const raw = (prevRaw + currRaw * 2 + nextRaw) / 4;
                    smoothed[i] = smoothed[i] * 0.88 + raw * 0.12;
                    if (smoothed[i] > framePeak) framePeak = smoothed[i];
                    if (smoothed[i] > 0.004) anyEnergy = true;
                }

                if (framePeak > localMax) {
                    localMax = localMax * 0.65 + framePeak * 0.35;
                } else {
                    localMax = Math.max(0.14, localMax * 0.992);
                }
            } else {
                for (let i = 0; i < BAND_COUNT; i++) {
                    smoothed[i] *= 0.9;
                    if (smoothed[i] > 0.004) anyEnergy = true;
                }
            }

            const curr = currentRgbRef.current;
            const target = targetRgbRef.current;
            let colorTransitioning = false;
            for (let c = 0; c < 3; c++) {
                const diff = target[c] - curr[c];
                if (Math.abs(diff) > 0.5) {
                    curr[c] += diff * 0.06;
                    colorTransitioning = true;
                } else {
                    curr[c] = target[c];
                }
            }
            const r = Math.round(curr[0]);
            const g = Math.round(curr[1]);
            const b = Math.round(curr[2]);

            const grad = ctx.createLinearGradient(0, h, 0, 0);
            grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
            grad.addColorStop(0.65, `rgba(${r}, ${g}, ${b}, 0.34)`);
            grad.addColorStop(1, "transparent");

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(0, h);

            const stepX = w / (BAND_COUNT - 1);
            for (let i = 0; i < BAND_COUNT; i++) {
                const x = i * stepX;
                const amp = Math.min(1, (smoothed[i] / localMax) * 0.88);
                const y = h - amp * h * 0.78;
                if (i === 0) {
                    ctx.lineTo(x, y);
                } else {
                    const prevX = (i - 1) * stepX;
                    const prevAmp = Math.min(1, (smoothed[i - 1] / localMax) * 0.88);
                    const prevY = h - prevAmp * h * 0.78;
                    const midX = (prevX + x) / 2;
                    ctx.quadraticCurveTo(prevX, prevY, midX, (prevY + y) / 2);
                }
            }

            ctx.lineTo(w, h);
            ctx.closePath();
            ctx.fill();

            if ((isPlaying && !reducedMotion) || anyEnergy || colorTransitioning) {
                rafId = requestAnimationFrame(drawFrame);
            }
        };

        rafId = requestAnimationFrame(drawFrame);
        return () => {
            window.removeEventListener("resize", resize);
            cancelAnimationFrame(rafId);
        };
    }, [isPlaying, reducedMotion]);

    return (
        <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
        >
            <canvas
                ref={canvasRef}
                className="h-full w-full opacity-25 blur-[25px]"
            />
        </div>
    );
}
