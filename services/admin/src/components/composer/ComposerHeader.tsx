import type { Track } from "@matify/types";
import { Check, Eye, ListMusic, SlidersHorizontal, Sparkles, X } from "lucide-react";
import type { ComposerTab } from "./composerUtils.ts";

interface ComposerHeaderProps {
    track: Track;
    isModified: boolean;
    syncedCount: number;
    totalCount: number;
    activeTab: ComposerTab;
    sessionOffsetMs: number;
    accentHex: string;
    onSelectTab: (tab: ComposerTab) => void;
    onShiftAll: (deltaSec: number) => void;
    onClose: () => void;
    onApply: () => void;
}

const TABS = [
    { id: "lyrics", code: "01", label: "Cue Sheet", icon: ListMusic },
    { id: "tap", code: "02", label: "Tap Sync", icon: Sparkles },
    { id: "timeline", code: "03", label: "Timeline", icon: SlidersHorizontal },
    { id: "preview", code: "04", label: "Monitor", icon: Eye },
] as const;

export function ComposerHeader({
    track,
    isModified,
    syncedCount,
    totalCount,
    activeTab,
    sessionOffsetMs,
    accentHex,
    onSelectTab,
    onShiftAll,
    onClose,
    onApply,
}: ComposerHeaderProps) {
    return (
        <header className="h-12 shrink-0 border-b border-zinc-800/80 bg-[#0c0c0e] px-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
                {track.coverUrl ? (
                    <img
                        src={track.coverUrl}
                        alt=""
                        className="h-7 w-7 shrink-0 rounded border border-zinc-800 object-cover bg-zinc-900"
                    />
                ) : (
                    <div className="h-7 w-7 shrink-0 rounded border border-zinc-800 bg-zinc-900" />
                )}
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                            Composer
                        </span>
                        <span className="text-zinc-700">/</span>
                        <h2 className="truncate text-xs font-semibold text-zinc-100">
                            {track.title}
                        </h2>
                        {isModified && (
                            <span className="rounded border border-amber-800/60 bg-amber-950/40 px-1.5 py-px font-mono text-[9px] uppercase tracking-wider text-amber-300">
                                Modified
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                        <span className="truncate">{track.artist || "Unknown Artist"}</span>
                        <span>·</span>
                        <span className="font-mono text-[10px] tabular-nums text-zinc-400">
                            {syncedCount}/{totalCount} tokens
                        </span>
                    </div>
                </div>
            </div>

            <nav aria-label="Composer modes" className="flex h-full items-stretch gap-1">
                {TABS.map(({ id, code, label, icon: Icon }) => {
                    const active = activeTab === id;
                    return (
                        <button
                            key={id}
                            type="button"
                            onClick={() => onSelectTab(id)}
                            className={`relative flex items-center gap-2 px-3 text-xs font-medium transition-colors cursor-pointer ${
                                active ? "text-zinc-100" : "text-zinc-500 hover:text-zinc-300"
                            }`}
                        >
                            <span className="font-mono text-[10px] text-zinc-600">{code}</span>
                            <Icon className="h-3.5 w-3.5" />
                            <span>{label}</span>
                            {active && (
                                <span
                                    className="absolute right-0 bottom-0 left-0 h-0.5"
                                    style={{ backgroundColor: accentHex }}
                                />
                            )}
                        </button>
                    );
                })}
            </nav>

            <div className="flex items-center gap-2.5">
                <div className="hidden xl:flex items-center rounded-md border border-zinc-800 bg-[#09090b] px-1.5 py-0.5">
                    <span className="px-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        Offset{" "}
                        {sessionOffsetMs !== 0 && (
                            <span className="text-zinc-300">
                                ({sessionOffsetMs > 0 ? `+${sessionOffsetMs}` : sessionOffsetMs}ms)
                            </span>
                        )}
                    </span>
                    {[-0.1, -0.05, 0.05, 0.1].map((delta) => (
                        <button
                            key={delta}
                            type="button"
                            onClick={() => onShiftAll(delta)}
                            className="rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                        >
                            {delta > 0 ? `+${delta * 1000}` : `${delta * 1000}`}
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900/80 px-3 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                >
                    <X className="h-3.5 w-3.5" />
                    Discard
                </button>
                <button
                    type="button"
                    onClick={onApply}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-100 px-3.5 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
                >
                    <Check className="h-3.5 w-3.5" />
                    Apply LRC
                </button>
            </div>
        </header>
    );
}
