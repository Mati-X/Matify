export interface LyricWord {
    start: number;
    end: number;
    text: string;
    isBackground?: boolean;
}

export interface LyricLine {
    time: number;
    text: string;
    singer?: number;
    isGroup?: boolean;
    words?: LyricWord[];
}

const LINE_TAG_REGEX = /^\[(\d{1,3}):(\d{2}(?:\.\d+)?)\]\s*(.*)$/;
const SINGER_COLORS_META_REGEX = /^\[matify-colors:\s*([^\]]+)\]$/i;
const SINGER_PREFIX_REGEX = /^(v\d+|v1\+v2|both|all):\s*(.*)$/i;
const WORD_TAG_REGEX = /<(\d{1,3}):(\d{2}(?:\.\d+)?)>/g;
const DEFAULT_LAST_WORD_DURATION = 1.5;
const MAX_LAST_WORD_DURATION = 3.0;

function parseTimestamp(minutes: string, seconds: string): number {
    return Number(minutes) * 60 + Number(seconds);
}

function parseLineWords(rawText: string): {
    words: LyricWord[];
    trailingEndTime: number | null;
} {
    const matches = Array.from(rawText.matchAll(WORD_TAG_REGEX));
    if (matches.length === 0) {
        return { words: [], trailingEndTime: null };
    }

    const words: LyricWord[] = [];
    let trailingEndTime: number | null = null;
    let parenDepth = 0;

    for (let i = 0; i < matches.length; i++) {
        const match = matches[i];
        const start = parseTimestamp(match[1], match[2]);
        const contentStart = (match.index ?? 0) + match[0].length;
        const contentEnd = i + 1 < matches.length ? (matches[i + 1].index ?? rawText.length) : rawText.length;
        const wordText = rawText.slice(contentStart, contentEnd).trim();

        if (!wordText) {
            if (i === matches.length - 1 && words.length > 0) {
                trailingEndTime = start;
            }
            continue;
        }

        const isBackground = parenDepth > 0 || wordText.startsWith("(");
        parenDepth += (wordText.match(/\(/g)?.length ?? 0) - (wordText.match(/\)/g)?.length ?? 0);
        parenDepth = Math.max(0, parenDepth);

        words.push({ start, end: start, text: wordText, ...(isBackground ? { isBackground: true } : {}) });
    }

    for (let i = 0; i < words.length - 1; i++) {
        words[i].end = Math.max(words[i].start, words[i + 1].start);
    }

    return { words, trailingEndTime };
}

export function parseSingerColors(lrcText: string): Record<number, string> {
    const colors: Record<number, string> = {};
    if (!lrcText) return colors;
    for (const line of lrcText.split(/\r?\n/)) {
        const match = SINGER_COLORS_META_REGEX.exec(line.trim());
        if (!match) continue;
        for (const pair of match[1].split(",")) {
            const [rawKey, rawVal] = pair.split("=").map((s) => s?.trim());
            if (!rawKey || !rawVal) continue;
            const num = rawKey.toLowerCase().startsWith("v")
                ? Number.parseInt(rawKey.slice(1), 10)
                : Number.parseInt(rawKey, 10);
            if (num >= 1 && /^#[0-9a-f]{3,8}$/i.test(rawVal)) {
                colors[num] = rawVal;
            }
        }
    }
    return colors;
}

export function parseLrc(lrcText: string): LyricLine[] {
    if (!lrcText) return [];
    const lines = lrcText.split(/\r?\n/);
    const lyrics: LyricLine[] = [];
    const trailingEnds: (number | null)[] = [];

    for (const line of lines) {
        const match = LINE_TAG_REGEX.exec(line);
        if (!match) continue;

        const [, minutes, seconds, matchedText] = match;
        const time = parseTimestamp(minutes, seconds);

        let singer: number | undefined;
        let isGroup = false;
        let rawText = matchedText;
        const singerMatch = SINGER_PREFIX_REGEX.exec(matchedText);
        if (singerMatch) {
            const tag = singerMatch[1].toLowerCase();
            if (tag === "both" || tag === "all" || tag === "v1+v2") {
                isGroup = true;
            } else if (tag.startsWith("v")) {
                const parsedNum = Number.parseInt(tag.slice(1), 10);
                if (parsedNum >= 1) singer = parsedNum;
            }
            rawText = singerMatch[2];
        }

        const { words, trailingEndTime } = parseLineWords(rawText);

        if (words.length > 0) {
            const joinedText = words.reduce((acc, w, idx) => {
                if (idx === 0) return w.text;
                return words[idx - 1].text.endsWith("-") ? acc + w.text : acc + " " + w.text;
            }, "");
            lyrics.push({
                time,
                text: joinedText || "···",
                ...(singer ? { singer } : {}),
                ...(isGroup ? { isGroup: true } : {}),
                words,
            });
            trailingEnds.push(trailingEndTime);
        } else {
            const cleanText = rawText.trim();
            lyrics.push({
                time,
                text: cleanText || "···",
                ...(singer ? { singer } : {}),
                ...(isGroup ? { isGroup: true } : {}),
            });
            trailingEnds.push(null);
        }
    }

    for (let i = 0; i < lyrics.length; i++) {
        const words = lyrics[i].words;
        if (!words || words.length === 0) continue;

        const lastWord = words[words.length - 1];
        const explicitEnd = trailingEnds[i];

        if (explicitEnd !== null) {
            lastWord.end = Math.max(lastWord.start, explicitEnd);
        } else if (i + 1 < lyrics.length) {
            const nextLineTime = lyrics[i + 1].time;
            lastWord.end = Math.max(
                lastWord.start,
                Math.min(nextLineTime, lastWord.start + MAX_LAST_WORD_DURATION)
            );
        } else {
            lastWord.end = lastWord.start + DEFAULT_LAST_WORD_DURATION;
        }
    }

    return lyrics;
}