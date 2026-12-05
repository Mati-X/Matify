import { Plus } from "lucide-react";
import type { CoverSwatch } from "@matify/media";
import { resolveSingerHex } from "./composerUtils.ts";

interface VoiceColorPickerProps {
    singerNumbers: number[];
    activeColorSinger: number;
    onSelectSinger: (num: number) => void;
    onAddSinger: () => void;
    singerColors: Record<number, string>;
    defaultColors: string[];
    coverSwatches: CoverSwatch[];
    onChangeColor: (singerNum: number, hex: string | null) => void;
    onResetAll: () => void;
}

export function VoiceColorPicker({
    singerNumbers,
    activeColorSinger,
    onSelectSinger,
    onAddSinger,
    singerColors,
    defaultColors,
    coverSwatches,
    onChangeColor,
    onResetAll,
}: VoiceColorPickerProps) {
    const activeResolvedHex = resolveSingerHex(singerColors, defaultColors, activeColorSinger);

    return (
        <div className="space-y-2.5">
            <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                    Voice Colors
                </span>
                {Object.keys(singerColors).length > 0 && (
                    <button
                        type="button"
                        onClick={onResetAll}
                        className="font-mono text-[10px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                        Reset Auto
                    </button>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-1">
                {singerNumbers.map((num) => {
                    const hex = resolveSingerHex(singerColors, defaultColors, num);
                    const active = activeColorSinger === num;
                    return (
                        <button
                            key={num}
                            type="button"
                            onClick={() => onSelectSinger(num)}
                            className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 font-mono text-[10px] transition-colors cursor-pointer ${
                                active
                                    ? "border-zinc-500 bg-zinc-800 text-zinc-100"
                                    : "border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-zinc-200"
                            }`}
                        >
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: hex }} />
                            V{num}
                        </button>
                    );
                })}
                <button
                    type="button"
                    onClick={onAddSinger}
                    title="Add another singer slot"
                    className="inline-flex items-center justify-center rounded border border-zinc-800 bg-[#09090b] p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                >
                    <Plus className="h-3 w-3" />
                </button>
            </div>

            <div className="space-y-1">
                <span className="block font-mono text-[9px] uppercase tracking-wider text-zinc-500">
                    Suggested from Cover
                </span>
                <div className="flex flex-wrap gap-1.5">
                    {coverSwatches.map((swatch) => {
                        const isCurrent =
                            activeResolvedHex.toLowerCase() === swatch.hex.toLowerCase();
                        return (
                            <button
                                key={swatch.hex}
                                type="button"
                                title={`${swatch.label} (${swatch.hex})`}
                                onClick={() => onChangeColor(activeColorSinger, swatch.hex)}
                                style={{ backgroundColor: swatch.hex }}
                                className={`h-5 w-5 rounded border transition-transform cursor-pointer ${
                                    isCurrent
                                        ? "scale-110 border-white ring-1 ring-white"
                                        : "border-black/40 hover:scale-105"
                                }`}
                            />
                        );
                    })}
                </div>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
                <label className="relative flex h-7 w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded border border-zinc-700 bg-[#09090b]">
                    <span className="h-full w-full" style={{ backgroundColor: activeResolvedHex }} />
                    <input
                        type="color"
                        value={
                            /^#[0-9a-f]{6}$/i.test(activeResolvedHex)
                                ? activeResolvedHex
                                : "#e4e4e7"
                        }
                        onChange={(e) => onChangeColor(activeColorSinger, e.target.value)}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                    />
                </label>
                <input
                    type="text"
                    value={singerColors[activeColorSinger] ?? activeResolvedHex}
                    onChange={(e) => {
                        const v = e.target.value;
                        if (/^#[0-9a-f]{0,6}$/i.test(v)) {
                            onChangeColor(activeColorSinger, v);
                        }
                    }}
                    placeholder="#rrggbb"
                    className="h-7 min-w-0 flex-1 rounded border border-zinc-800 bg-[#09090b] px-2 font-mono text-[11px] uppercase text-zinc-200 focus:border-zinc-600"
                />
                {singerColors[activeColorSinger] && (
                    <button
                        type="button"
                        onClick={() => onChangeColor(activeColorSinger, null)}
                        className="h-7 rounded border border-zinc-800 bg-zinc-900 px-2 font-mono text-[10px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                    >
                        Auto
                    </button>
                )}
            </div>
        </div>
    );
}
