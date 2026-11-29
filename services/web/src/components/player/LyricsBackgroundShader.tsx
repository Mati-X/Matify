import { useEffect, useRef } from "react";
import Kawarp from "@kawarp/core";

interface LyricsBackgroundShaderProps {
    coverUrl?: string | null;
    motionCoverUrl?: string | null;
    colorPalette?: Record<string, string> | null;
    reducedMotion?: boolean;
    onVideoElement?: (video: HTMLVideoElement | null) => void;
}

export default function LyricsBackgroundShader({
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
            saturation: 1.35,
            tintColor: [0, 0, 0],
            tintIntensity: 0.38,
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

        const loadFallbackGradient = () => {
            if (cancelled) return;
            const c0 = colorPalette?.darkVibrant || colorPalette?.darkMuted || "#141824";
            const c1 = colorPalette?.vibrant || colorPalette?.lightVibrant || "#2d2246";
            const c2 = colorPalette?.muted || colorPalette?.darkVibrant || "#1b2c3a";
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

    return (
        <>
            <canvas
                ref={canvasRef}
                aria-hidden="true"
                className="w-full h-full block pointer-events-none"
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
