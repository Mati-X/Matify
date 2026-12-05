import type { ColorPalette, LyricLine } from "@matify/types";
import { tintHexWithWhite } from "@matify/media";

export type ComposerTab = "lyrics" | "tap" | "timeline" | "preview";
export type PlaybackSpeed = 0.5 | 0.75 | 1 | 1.25 | 1.5;

export interface WordCursor {
    lineIdx: number;
    wordIdx: number;
}

export interface TimelineDragState {
    lineIdx: number;
    wordIdx: number;
    mode: "move" | "resize-start" | "resize-end";
    startX: number;
    origStart: number;
    origEnd: number;
}

export const SPEED_OPTIONS: readonly PlaybackSpeed[] = [0.5, 0.75, 1, 1.25, 1.5];

export function formatDurationShort(sec: number): string {
    const safe = Math.max(0, sec);
    const m = Math.floor(safe / 60);
    const s = Math.floor(safe % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
}

export function advanceWordCursor(
    lines: LyricLine[],
    lineIdx: number,
    wordIdx: number
): WordCursor | null {
    const currentWords = lines[lineIdx]?.words;
    if (currentWords && wordIdx + 1 < currentWords.length) {
        return { lineIdx, wordIdx: wordIdx + 1 };
    }
    for (let i = lineIdx + 1; i < lines.length; i++) {
        if (lines[i].words && lines[i].words!.length > 0) {
            return { lineIdx: i, wordIdx: 0 };
        }
    }
    return null;
}

export function retreatWordCursor(
    lines: LyricLine[],
    lineIdx: number,
    wordIdx: number
): WordCursor | null {
    if (wordIdx > 0) {
        return { lineIdx, wordIdx: wordIdx - 1 };
    }
    for (let i = lineIdx - 1; i >= 0; i--) {
        const w = lines[i]?.words;
        if (w && w.length > 0) {
            return { lineIdx: i, wordIdx: w.length - 1 };
        }
    }
    return null;
}

export function buildDefaultSingerColors(palette?: ColorPalette | null): string[] {
    const c1 = tintHexWithWhite(palette?.lightVibrant || palette?.vibrant || "#93c5fd", 0.65);
    const raw2 =
        palette?.lightMuted &&
        palette.lightMuted.toLowerCase() !== (palette?.lightVibrant ?? "").toLowerCase()
            ? palette.lightMuted
            : palette?.muted || "#fcd34d";
    const c2 = tintHexWithWhite(raw2, 0.72);
    return [c1, c2, "#a5b4fc", "#6ee7b7", "#fda4af", "#f9a8d4"];
}

export function resolveSingerHex(
    singerColors: Record<number, string>,
    defaultColors: string[],
    singerNum?: number,
    isGroup?: boolean
): string {
    if (isGroup) return "#fafafa";
    if (!singerNum) return "#e4e4e7";
    return singerColors[singerNum] || defaultColors[(singerNum - 1) % defaultColors.length];
}
