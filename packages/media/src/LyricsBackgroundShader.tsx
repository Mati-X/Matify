import { useEffect, useRef } from "react";
import Kawarp from "@kawarp/core";
import type { ColorPalette } from "@matify/types";

export interface LyricsBackgroundShaderProps {
    coverUrl?: string | null;
    motionCoverUrl?: string | null;
    colorPalette?: ColorPalette | Record<string, string> | null;
    reducedMotion?: boolean;
    onVideoElement?: (video: HTMLVideoElement | null) => void;
}

function hexLuminance(hex?: string): number | null {
    if (!hex || !hex.startsWith("#")) return null;
    const clean = hex.slice(1).trim();
    const norm =
        clean.length === 3
            ? clean
                  .split("")
                  .map((c) => c + c)
                  .join("")
            : clean.slice(0, 6);
    if (!/^[0-9a-f]{6}$/i.test(norm)) return null;
    const r = Number.parseInt(norm.slice(0, 2), 16) / 255;
    const g = Number.parseInt(norm.slice(2, 4), 16) / 255;
    const b = Number.parseInt(norm.slice(4, 6), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function computeAdaptiveBrightness(
    colorPalette?: ColorPalette | Record<string, string> | null
): number {
    const palette = colorPalette as Record<string, string | undefined> | null | undefined;
    const samples = [
        hexLuminance(palette?.vibrant),
        hexLuminance(palette?.muted),
        hexLuminance(palette?.lightVibrant),
        hexLuminance(palette?.darkVibrant),
    ].filter((v): v is number => v !== null);

    if (samples.length === 0) return 0.82;
    const avgLum = samples.reduce((a, b) => a + b, 0) / samples.length;
    return Math.min(0.95, Math.max(0.66, 0.96 - avgLum * 0.42));
}

export function LyricsBackgroundShader({
    coverUrl,
    motionCoverUrl,
    colorPalette,
    reducedMotion = false,
    onVideoElement,
}: LyricsBackgroundShaderProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const kawarpRef = useRef<Kawarp | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const kawarp = new Kawarp(canvas, {
            warpIntensity: 1.0,
            blurPasses: 8,
            animationSpeed: 0.9,
            transitionDuration: 900,
            saturation: 1.55,
            tintColor: [0, 0, 0],
            tintIntensity: 0.22,
            dithering: 0.008,
            scale: 1.15,
        });
        kawarpRef.current = kawarp;

        const handleResize = () => kawarp.resize();
        window.addEventListener("resize", handleResize);

        if (!reducedMotion) {
            kawarp.start();
        } else {
            kawarp.renderFrame(0);
        }

        return () => {
            window.removeEventListener("resize", handleResize);
            kawarp.unloadVideo();
            kawarp.dispose();
            kawarpRef.current = null;
        };
    }, [reducedMotion]);

    useEffect(() => {
        const kawarp = kawarpRef.current;
        if (!kawarp) return;

        let cancelled = false;
        const palette = colorPalette as Record<string, string | undefined> | null | undefined;

        const loadFallbackGradient = () => {
            if (cancelled) return;
            const c0 = palette?.darkVibrant || palette?.darkMuted || "#141824";
            const c1 = palette?.vibrant || palette?.lightVibrant || "#2d2246";
            const c2 = palette?.muted || palette?.darkVibrant || "#1b2c3a";
            kawarp.loadGradient([c0, c1, c2], 135);
            if (reducedMotion) kawarp.renderFrame(0);
        };

        const loadStaticCover = () => {
            if (cancelled) return;
            if (!coverUrl) {
                loadFallbackGradient();
                return;
            }
            kawarp
                .loadImage(coverUrl)
                .then(() => {
                    if (!cancelled && reducedMotion) {
                        kawarp.renderFrame(0);
                    }
                })
                .catch(() => {
                    loadFallbackGradient();
                });
        };

        if (motionCoverUrl && !reducedMotion && videoRef.current) {
            const video = videoRef.current;
            video.src = motionCoverUrl;
            video.play().catch(() => {});

            kawarp.loadVideo(video, {
                sampleWidth: 128,
                sampleHeight: 72,
                frameRate: 24,
                smoothing: 300,
                onError: () => {
                    loadStaticCover();
                },
            });

            return () => {
                cancelled = true;
                kawarp.unloadVideo();
                video.pause();
                video.removeAttribute("src");
                video.load();
            };
        }

        kawarp.unloadVideo();
        loadStaticCover();

        return () => {
            cancelled = true;
        };
    }, [coverUrl, motionCoverUrl, colorPalette, reducedMotion]);

    const brightness = computeAdaptiveBrightness(colorPalette);

    return (
        <>
            <canvas
                ref={canvasRef}
                aria-hidden="true"
                className="w-full h-full block pointer-events-none transition-[filter] duration-700"
                style={{
                    filter: `brightness(${brightness.toFixed(2)}) saturate(1.22) contrast(1.06)`,
                }}
            />
            <video
                ref={(el) => {
                    videoRef.current = el;
                    onVideoElement?.(el);
                }}
                crossOrigin="anonymous"
                autoPlay
                loop
                muted
                playsInline
                aria-hidden="true"
                className="hidden"
            />
        </>
    );
}
