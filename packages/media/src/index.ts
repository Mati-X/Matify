import { useEffect, useRef, type RefObject } from "react";
import Hls from "hls.js";

export interface UseHlsAudioOptions {
    onManifestParsed?: () => void;
}

/**
 * Attaches an HLS manifest URL to an HTMLAudioElement using hls.js or native Safari playback.
 */
export function useHlsAudio(
    audioRef: RefObject<HTMLAudioElement | null>,
    manifestUrl: string | null | undefined,
    options?: UseHlsAudioOptions
): void {
    const hlsRef = useRef<Hls | null>(null);
    const onManifestParsedRef = useRef(options?.onManifestParsed);
    onManifestParsedRef.current = options?.onManifestParsed;

    useEffect(() => {
        const audio = audioRef.current;
        if (!audio || !manifestUrl) return;

        if (hlsRef.current) {
            hlsRef.current.destroy();
            hlsRef.current = null;
        }

        if (Hls.isSupported()) {
            const hls = new Hls();
            hlsRef.current = hls;

            hls.loadSource(manifestUrl);
            hls.attachMedia(audio);

            hls.on(Hls.Events.MANIFEST_PARSED, () => {
                onManifestParsedRef.current?.();
            });

            hls.on(Hls.Events.ERROR, (_event, data) => {
                if (!data.fatal) return;
                switch (data.type) {
                    case Hls.ErrorTypes.NETWORK_ERROR:
                        hls.startLoad();
                        break;
                    case Hls.ErrorTypes.MEDIA_ERROR:
                        hls.recoverMediaError();
                        break;
                    default:
                        hls.destroy();
                        break;
                }
            });

            return () => {
                hls.destroy();
                if (hlsRef.current === hls) {
                    hlsRef.current = null;
                }
            };
        }

        if (audio.canPlayType("application/vnd.apple.mpegurl")) {
            audio.src = manifestUrl;
            const handleLoadedMetadata = () => {
                onManifestParsedRef.current?.();
            };
            audio.addEventListener("loadedmetadata", handleLoadedMetadata, { once: true });
            return () => {
                audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
            };
        }
    }, [audioRef, manifestUrl]);
}

export * from "./LyricsBackgroundShader.tsx";
export * from "./InstrumentalDots.tsx";
export * from "./LyricsStage.tsx";
export * from "./CustomSlider.tsx";
export * from "./usePrefersReducedMotion.ts";
