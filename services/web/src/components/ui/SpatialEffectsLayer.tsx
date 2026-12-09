import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@matify/media";
import { subscribeLightDrop } from "../../utils/spatialEffects.ts";

const DEFAULT_DROP_COLOR = "#34d399";
const DROP_DURATION_MS = 300;
const SPLASH_DURATION_MS = 420;

export function SpatialEffectsLayer() {
    const reducedMotion = usePrefersReducedMotion();
    const dropXRef = useRef<HTMLDivElement | null>(null);
    const dropYRef = useRef<HTMLDivElement | null>(null);
    const splashRef = useRef<HTMLDivElement | null>(null);
    const activeAnimsRef = useRef<{
        x?: Animation;
        y?: Animation;
        splash?: Animation;
    }>({});
    const pendingImpactRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        if (reducedMotion) return;

        return subscribeLightDrop((payload) => {
            const dropX = dropXRef.current;
            const dropY = dropYRef.current;
            const splash = splashRef.current;

            if (!dropX || !dropY || !splash) {
                payload.onImpact();
                return;
            }

            let startX = payload.x;
            let startY = payload.y;

            const isFlying =
                activeAnimsRef.current.x?.playState === "running" ||
                activeAnimsRef.current.y?.playState === "running";

            if (isFlying) {
                const rect = dropY.getBoundingClientRect();
                if (rect.width > 0 || rect.height > 0) {
                    startX = rect.left + rect.width / 2;
                    startY = rect.top + rect.height / 2;
                }
                if (activeAnimsRef.current.x) {
                    activeAnimsRef.current.x.onfinish = null;
                    activeAnimsRef.current.x.cancel();
                }
                if (activeAnimsRef.current.y) {
                    activeAnimsRef.current.y.onfinish = null;
                    activeAnimsRef.current.y.cancel();
                }
                pendingImpactRef.current = null;
            }

            const barRect = document
                .querySelector("[data-player-bar]")
                ?.getBoundingClientRect();
            const barCenterX = barRect
                ? barRect.left + barRect.width / 2
                : window.innerWidth / 2;
            const targetX = startX + (barCenterX - startX) * 0.45;
            const targetY = barRect ? barRect.top + 2 : window.innerHeight - 84;

            const color = payload.color || DEFAULT_DROP_COLOR;
            pendingImpactRef.current = payload.onImpact;

            dropY.style.backgroundColor = color;
            dropY.style.boxShadow = `0 0 16px 4px ${color}, 0 0 6px 1px #ffffff`;
            dropY.style.opacity = "1";

            const xAnim = dropX.animate(
                [
                    { transform: `translate3d(${startX}px, 0, 0)` },
                    { transform: `translate3d(${targetX}px, 0, 0)` },
                ],
                {
                    duration: DROP_DURATION_MS,
                    easing: "linear",
                    fill: "forwards",
                }
            );

            const peakY = Math.min(startY, targetY) - 38;
            const yAnim = dropY.animate(
                [
                    { transform: `translate3d(0, ${startY}px, 0) scale(1)` },
                    {
                        transform: `translate3d(0, ${peakY}px, 0) scale(0.9, 1.15)`,
                        offset: 0.35,
                    },
                    { transform: `translate3d(0, ${targetY}px, 0) scale(1.25, 0.7)` },
                ],
                {
                    duration: DROP_DURATION_MS,
                    easing: "cubic-bezier(0.32, 0, 0.67, 0.85)",
                    fill: "none",
                }
            );

            activeAnimsRef.current.x = xAnim;
            activeAnimsRef.current.y = yAnim;

            yAnim.onfinish = () => {
                dropY.style.opacity = "0";
                const onImpact = pendingImpactRef.current;
                pendingImpactRef.current = null;
                onImpact?.();

                if (typeof navigator !== "undefined" && "vibrate" in navigator) {
                    navigator.vibrate?.(12);
                }

                activeAnimsRef.current.splash?.cancel();
                const originPct = Math.max(
                    5,
                    Math.min(95, (targetX / Math.max(1, window.innerWidth)) * 100)
                );
                splash.style.top = `${targetY - 1}px`;
                splash.style.transformOrigin = `${originPct}% center`;
                splash.style.background = `linear-gradient(90deg, transparent 0%, ${color} 35%, #ffffff 50%, ${color} 65%, transparent 100%)`;
                splash.style.boxShadow = `0 0 18px 2px ${color}`;

                activeAnimsRef.current.splash = splash.animate(
                    [
                        { transform: "scaleX(0.06)", opacity: 0.95 },
                        { transform: "scaleX(1)", opacity: 0 },
                    ],
                    {
                        duration: SPLASH_DURATION_MS,
                        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
                        fill: "none",
                    }
                );
            };
        });
    }, [reducedMotion]);

    return (
        <div className="fixed inset-0 pointer-events-none z-[60] overflow-hidden">
            <div ref={dropXRef} className="fixed top-0 left-0 will-change-transform">
                <div
                    ref={dropYRef}
                    className="w-3.5 h-3.5 rounded-full -translate-x-1/2 -translate-y-1/2 opacity-0 will-change-transform"
                />
            </div>
            <div
                ref={splashRef}
                className="fixed left-0 right-0 h-[3px] opacity-0 will-change-transform"
            />
        </div>
    );
}

export default SpatialEffectsLayer;
