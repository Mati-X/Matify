import React, { useRef } from "react";
import { usePrefersReducedMotion } from "@matify/media";

interface WaterButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    iconEcho?: boolean;
}

export function WaterButton({
    children,
    className = "",
    iconEcho = false,
    onPointerDown,
    disabled,
    ...rest
}: WaterButtonProps) {
    const reducedMotion = usePrefersReducedMotion();
    const waveLayerRef = useRef<HTMLSpanElement | null>(null);
    const echoPrimaryRef = useRef<HTMLSpanElement | null>(null);
    const echoSecondaryRef = useRef<HTMLSpanElement | null>(null);

    const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
        onPointerDown?.(e);
        if (disabled || reducedMotion) return;

        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
            navigator.vibrate?.(8);
        }

        if (iconEcho) {
            echoPrimaryRef.current?.animate(
                [
                    {
                        transform: "scale(1)",
                        opacity: 0.95,
                        filter: "drop-shadow(0 0 4px currentColor)",
                    },
                    {
                        transform: "scale(1.65)",
                        opacity: 0.5,
                        filter: "drop-shadow(0 0 8px currentColor) blur(0.6px)",
                        offset: 0.55,
                    },
                    {
                        transform: "scale(2.05)",
                        opacity: 0,
                        filter: "blur(2.5px)",
                    },
                ],
                { duration: 640, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }
            );
            echoSecondaryRef.current?.animate(
                [
                    { transform: "scale(1)", opacity: 0.65, filter: "blur(0px)" },
                    { transform: "scale(2.35)", opacity: 0, filter: "blur(3px)" },
                ],
                { duration: 740, delay: 95, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }
            );
            return;
        }

        // Outward luminous refraction ring from the circular button edge
        const rect = e.currentTarget.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height);
        const ring = document.createElement("span");
        Object.assign(ring.style, {
            position: "absolute",
            left: "50%",
            top: "50%",
            width: `${size}px`,
            height: `${size}px`,
            borderRadius: "9999px",
            pointerEvents: "none",
            border: "2px solid color-mix(in srgb, var(--track-accent, #ffffff) 55%, rgba(255,255,255,0.85))",
            background:
                "radial-gradient(circle, transparent 56%, rgba(255,255,255,0.22) 82%, transparent 100%)",
            boxShadow:
                "inset 0 0 10px rgba(255, 255, 255, 0.4), 0 0 16px color-mix(in srgb, var(--track-accent, #ffffff) 45%, transparent)",
            backdropFilter: "blur(1.5px) brightness(1.35)",
            WebkitBackdropFilter: "blur(1.5px) brightness(1.35)",
        });
        waveLayerRef.current?.appendChild(ring);

        const anim = ring.animate(
            [
                { transform: "translate(-50%, -50%) scale(0.95)", opacity: 0.95 },
                { transform: "translate(-50%, -50%) scale(1.75)", opacity: 0 },
            ],
            { duration: 640, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }
        );
        anim.onfinish = () => ring.remove();
    };

    return (
        <button
            type="button"
            disabled={disabled}
            onPointerDown={handlePointerDown}
            className={`relative overflow-visible inline-flex items-center justify-center ${
                reducedMotion
                    ? ""
                    : "active:scale-[0.88] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
            } ${className}`}
            {...rest}
        >
            <span
                ref={waveLayerRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-visible rounded-[inherit]"
            />

            {iconEcho && (
                <>
                    <span
                        ref={echoPrimaryRef}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0"
                    >
                        {children}
                    </span>
                    <span
                        ref={echoSecondaryRef}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0"
                    >
                        {children}
                    </span>
                </>
            )}

            <span className="relative z-10 inline-flex items-center justify-center">
                {children}
            </span>
        </button>
    );
}
