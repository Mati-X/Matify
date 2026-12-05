import {api} from "./client.ts";
import type {Track} from "../store/usePlayerStore.ts";

export interface LyricWord {
    start: number;
    end: number;
    text: string;
    isBackground?: boolean;
}

export interface LyricLine {
    time: number; // czas w sekundach
    text: string;
    singer?: number;
    isGroup?: boolean;
    words?: LyricWord[];
}

export const getTracks = async () => {
    const { data } = await api.get<{ tracks: Track[] }>('/tracks');
    return data.tracks;
};

export const getLyrics = async (trackId: string): Promise<LyricLine[]> => {
    const { data } = await api.get<{ parsed: LyricLine[] }>(`/tracks/${trackId}/lyrics`);
    return data.parsed || [];
};

export interface ArtistProfile {
    id: string;
    name: string;
    imageUrl?: string | null;
}

export const getAllArtists = async (): Promise<ArtistProfile[]> => {
    const { data } = await api.get<{ artists: ArtistProfile[] }>("/artists");
    return data.artists ?? [];
};

export const getArtistProfile = async (name: string): Promise<ArtistProfile | null> => {
    const { data } = await api.get<{ artist: ArtistProfile | null }>(
        `/artists/profile?name=${encodeURIComponent(name)}`
    );
    return data.artist ?? null;
};

export const recordPlay = async (trackId: string): Promise<void> => {
    await api.post(`/tracks/${trackId}/play`);
};