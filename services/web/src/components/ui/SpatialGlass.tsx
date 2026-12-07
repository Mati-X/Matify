import type { ReactNode } from "react";

interface SpatialGlassProps {
    children: ReactNode;
    className?: string;
    contentClassName?: string;
    edgeFade?: "top" | "none";
}

export function SpatialGlass({
    children,
    className = "",
    contentClassName = "",
    edgeFade = "none",
}: SpatialGlassProps) {
    return (
        <div
            className={`relative overflow-hidden backdrop-blur-2xl backdrop-brightness-20 ${className}`}
            style={{
                backgroundImage:
                    "radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--track-accent, #10b981) 18%, rgba(12, 12, 16, 0.78)) 0%, rgba(12, 12, 16, 0.42) 68%, rgba(12, 12, 16, 0.16) 100%)",
            }}
        >
            <div
                className={`relative z-10 h-full w-full ${contentClassName}`}
                style={
                    edgeFade === "top"
                        ? {
                              maskImage:
                                  "linear-gradient(to bottom, transparent 0%, black 44px, black 100%)",
                              WebkitMaskImage:
                                  "linear-gradient(to bottom, transparent 0%, black 44px, black 100%)",
                          }
                        : undefined
                }
            >
                {children}
            </div>

            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-20 rounded-[inherit]"
                style={{
                    padding: "1px",
                    background:
                        "linear-gradient(135deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.12) 32%, transparent 64%)",
                    WebkitMask:
                        "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
                    WebkitMaskComposite: "xor",
                    maskComposite: "exclude",
                    opacity: 0.25,
                }}
            />
        </div>
    );
}
