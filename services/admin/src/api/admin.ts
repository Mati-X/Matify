import type { Artist, Playlist, Track, User } from "@matify/types";
import { api } from "./client.ts";

export interface PlaylistEntry {
    entryId: string;
    position: number;
    track: Track;
    addedBy: { id: string; username: string } | null;
}

export async function loginAdmin(email: string, password: string): Promise<{ token: string; user: User }> {
    const { data } = await api.post<{ token: string; user: User }>("/auth/login", { email, password });
    return data;
}

export async function getTracks(): Promise<Track[]> {
    const { data } = await api.get<{ tracks: Track[] }>("/tracks");
    return data.tracks;
}

export async function uploadTrack(file: File, onProgress: (percent: number) => void): Promise<void> {
    const formData = new FormData();
    formData.append("file", file);
    await api.post("/tracks/upload", formData, {
        onUploadProgress: (e) => {
            if (e.total) {
                onProgress(Math.round((e.loaded * 100) / e.total));
            }
        },
    });
}

export async function updateTrack(
    id: string,
    payload: { title?: string; artist?: string | null; album?: string | null; trackNumber?: number | null }
): Promise<Track> {
    const { data } = await api.patch<{ track: Track }>(`/tracks/${id}`, payload);
    return data.track;
}

export async function deleteTrack(id: string): Promise<void> {
    await api.delete(`/tracks/${id}`);
}

export async function uploadTrackCover(trackId: string, file: File): Promise<string> {
    const formData = new FormData();
    formData.append("file", file);
    const { data } = await api.post<{ coverUrl: string }>(`/tracks/${trackId}/cover`, formData);
    return data.coverUrl;
}

export async function uploadMotionCover(trackId: string, file: File): Promise<void> {
    const formData = new FormData();
    formData.append("file", file);
    await api.post(`/tracks/${trackId}/motion`, formData);
}

export async function updateLyrics(trackId: string, syncedLyrics: string, plainLyrics?: string): Promise<void> {
    await api.put(`/tracks/${trackId}/lyrics`, { syncedLyrics, plainLyrics });
}

export async function bulkUpdateAlbum(
    oldAlbum: string,
    payload: { newAlbum?: string; coverUrl?: string | null; motion_cover_url?: string | null }
): Promise<void> {
    await api.patch("/tracks/bulk/album", { oldAlbum, ...payload });
}

export async function bulkUpdateArtist(oldArtist: string, newArtist: string): Promise<void> {
    await api.patch("/tracks/bulk/artist", { oldArtist, newArtist });
}

export async function getArtists(): Promise<Artist[]> {
    const { data } = await api.get<{ artists: Artist[] }>("/artists");
    return data.artists;
}

export async function uploadArtistImage(artistName: string, file: File): Promise<string> {
    const formData = new FormData();
    formData.append("file", file);
    const { data } = await api.post<{ imageUrl: string }>(
        `/artists/image?name=${encodeURIComponent(artistName)}`,
        formData
    );
    return data.imageUrl;
}

export async function getOfficialPlaylists(): Promise<Playlist[]> {
    const { data } = await api.get<{ playlists: Playlist[] }>("/playlists/official");
    return data.playlists;
}

export async function createOfficialPlaylist(title: string, description?: string): Promise<Playlist> {
    const { data } = await api.post<{ playlist: Playlist }>("/playlists", {
        title,
        description,
        isPublic: true,
        isOfficial: true,
    });
    return data.playlist;
}

export async function getPlaylistDetail(id: string): Promise<{ playlist: Playlist; tracks: PlaylistEntry[] }> {
    const { data } = await api.get<{ playlist: Playlist; tracks: PlaylistEntry[] }>(`/playlists/${id}`);
    return data;
}

export async function addTrackToPlaylist(playlistId: string, trackId: string, position: number): Promise<void> {
    await api.post(`/playlists/${playlistId}/tracks`, { trackId, position });
}

export async function removeEntryFromPlaylist(playlistId: string, entryId: string): Promise<void> {
    await api.delete(`/playlists/${playlistId}/tracks/${entryId}`);
}

export async function deletePlaylist(id: string): Promise<void> {
    await api.delete(`/playlists/${id}`);
}
