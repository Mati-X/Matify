export type RoleType = "user" | "admin";

export interface User {
    id: string;
    username: string;
    email: string;
    role: RoleType;
}

export interface ColorPalette {
    vibrant?: string;
    darkVibrant?: string;
    lightVibrant?: string;
    muted?: string;
    darkMuted?: string;
    lightMuted?: string;
}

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

export interface Track {
    id: string;
    title: string;
    artist?: string | null;
    album?: string | null;
    trackNumber?: number | null;
    durationMs?: number | null;
    hlsManifestUrl: string;
    coverUrl?: string | null;
    colorPalette?: ColorPalette | null;
    motion_cover_url?: string | null;
    syncedLyrics?: string | null;
    plainLyrics?: string | null;
    playCount?: number;
    createdAt?: string | null;
}

export interface Playlist {
    id: string;
    title: string;
    description: string | null;
    userId: string | null;
    isPublic: boolean;
    isOfficial?: boolean;
    createdAt: string;
}

export interface EqualizerPreset {
    id: string;
    name: string;
    type: string;
    preamp: string;
    gains: Record<string, number>;
    isDefault: boolean;
    createdAt: string;
}

export interface Artist {
    id: string;
    name: string;
    imageUrl?: string | null;
    createdAt?: string;
}
