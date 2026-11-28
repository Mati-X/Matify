import { useEffect, useMemo, useState } from "react";
import { Disc3, Heart, ListMusic, User } from "lucide-react";
import { type ArtistProfile, getAllArtists, getTracks } from "../../api/tracks.ts";
import { getOfficialPlaylists, type Playlist } from "../../api/playlists.ts";
import { type Track } from "../../store/usePlayerStore.ts";
import { useUIStore } from "../../store/useUIStore.ts";
import { parseArtists } from "../../utils/trackFormatters.ts";
import TrackList from "./TrackList.tsx";

interface HomeAlbum {
    name: string;
    artist: string;
    coverUrl: string | null;
    trackCount: number;
}

interface HomeArtist {
    name: string;
    imageUrl: string | null;
    trackCount: number;
}

function HomeView() {
    const [tracks, setTracks] = useState<Track[]>([]);
    const [artistProfiles, setArtistProfiles] = useState<ArtistProfile[]>([]);
    const [officialPlaylists, setOfficialPlaylists] = useState<Playlist[]>([]);

    const openTab = useUIStore((s) => s.openTab);

    useEffect(() => {
        getTracks().then(setTracks).catch(() => {});
        getAllArtists().then(setArtistProfiles).catch(() => {});
        getOfficialPlaylists().then(setOfficialPlaylists).catch(() => {});
    }, []);

    const albums = useMemo<HomeAlbum[]>(() => {
        const map = new Map<string, HomeAlbum>();
        for (const t of tracks) {
            if (!t.album) continue;
            const existing = map.get(t.album);
            if (existing) {
                existing.trackCount += 1;
                if (!existing.coverUrl && t.coverUrl) existing.coverUrl = t.coverUrl;
            } else {
                map.set(t.album, {
                    name: t.album,
                    artist: parseArtists(t.artist)[0] ?? "Unknown Artist",
                    coverUrl: t.coverUrl ?? null,
                    trackCount: 1,
                });
            }
        }
        return Array.from(map.values()).sort((a, b) => b.trackCount - a.trackCount);
    }, [tracks]);

    const artists = useMemo<HomeArtist[]>(() => {
        const imageMap = new Map(artistProfiles.map((a) => [a.name, a.imageUrl ?? null]));
        const map = new Map<string, HomeArtist>();
        for (const t of tracks) {
            for (const name of parseArtists(t.artist)) {
                const existing = map.get(name);
                if (existing) {
                    existing.trackCount += 1;
                    if (!existing.imageUrl && t.coverUrl) existing.imageUrl = t.coverUrl;
                } else {
                    map.set(name, {
                        name,
                        imageUrl: imageMap.get(name) ?? t.coverUrl ?? null,
                        trackCount: 1,
                    });
                }
            }
        }
        return Array.from(map.values()).sort((a, b) => b.trackCount - a.trackCount);
    }, [tracks, artistProfiles]);

    const popularTracks = useMemo(() => {
        return [...tracks]
            .sort((a, b) => {
                const pa = (a as Track & { playCount?: number }).playCount ?? 0;
                const pb = (b as Track & { playCount?: number }).playCount ?? 0;
                return pb - pa;
            })
            .slice(0, 8);
    }, [tracks]);

    return (
        <div className="flex-1 px-8 py-6 space-y-10">
            <section className="space-y-4">
                <h1 className="text-3xl font-black tracking-tight text-white">Home</h1>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    <button
                        type="button"
                        onClick={() => openTab({ id: "favorites", title: "Liked Songs", type: "favorites" })}
                        className="flex items-center gap-3.5 rounded-xl bg-neutral-900/70 hover:bg-neutral-800/80 border border-white/5 overflow-hidden pr-3 text-left transition-colors cursor-pointer"
                    >
                        <div className="w-14 h-14 shrink-0 bg-gradient-to-br from-indigo-600 to-emerald-400 flex items-center justify-center">
                            <Heart className="w-6 h-6 text-white" fill="currentColor" />
                        </div>
                        <span className="font-semibold text-sm text-white truncate">Liked Songs</span>
                    </button>

                    {officialPlaylists.slice(0, 3).map((pl) => (
                        <button
                            key={pl.id}
                            type="button"
                            onClick={() =>
                                openTab({
                                    id: `playlist:${pl.id}`,
                                    title: pl.title,
                                    type: "playlist",
                                    entityId: pl.id,
                                })
                            }
                            className="flex items-center gap-3.5 rounded-xl bg-neutral-900/70 hover:bg-neutral-800/80 border border-white/5 overflow-hidden pr-3 text-left transition-colors cursor-pointer"
                        >
                            <div className="w-14 h-14 shrink-0 bg-emerald-500/20 flex items-center justify-center text-emerald-400">
                                <ListMusic className="w-6 h-6" />
                            </div>
                            <div className="min-w-0">
                                <p className="font-semibold text-sm text-white truncate">{pl.title}</p>
                                <p className="text-xs text-emerald-400">Official Playlist</p>
                            </div>
                        </button>
                    ))}
                </div>
            </section>

            {popularTracks.length > 0 && (
                <section className="space-y-3">
                    <h2 className="text-xl font-bold text-white">Popular Tracks</h2>
                    <TrackList tracks={popularTracks} variant="default" className="m-0" />
                </section>
            )}

            {albums.length > 0 && (
                <section className="space-y-4">
                    <h2 className="text-xl font-bold text-white">Albums</h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                        {albums.slice(0, 18).map((album) => (
                            <button
                                key={album.name}
                                type="button"
                                onClick={() =>
                                    openTab({
                                        id: `album:${album.name}`,
                                        title: album.name,
                                        type: "album",
                                        entityId: album.name,
                                    })
                                }
                                className="group flex flex-col gap-2.5 p-3 rounded-xl bg-neutral-900/50 hover:bg-neutral-800/75 border border-white/5 text-left transition-colors cursor-pointer"
                            >
                                <div className="w-full aspect-square rounded-lg overflow-hidden bg-neutral-800 flex items-center justify-center shadow-lg">
                                    {album.coverUrl ? (
                                        <img
                                            src={album.coverUrl}
                                            alt={album.name}
                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                        />
                                    ) : (
                                        <Disc3 className="w-10 h-10 text-neutral-500" />
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-white truncate">{album.name}</p>
                                    <p className="text-xs text-neutral-400 truncate">
                                        {album.artist} • {album.trackCount} tracks
                                    </p>
                                </div>
                            </button>
                        ))}
                    </div>
                </section>
            )}

            {artists.length > 0 && (
                <section className="space-y-4 pb-8">
                    <h2 className="text-xl font-bold text-white">Artists</h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-4">
                        {artists.slice(0, 16).map((artist) => (
                            <button
                                key={artist.name}
                                type="button"
                                onClick={() =>
                                    openTab({
                                        id: `artist:${artist.name}`,
                                        title: artist.name,
                                        type: "artist",
                                        entityId: artist.name,
                                    })
                                }
                                className="group flex flex-col items-center gap-2.5 p-3 rounded-xl bg-neutral-900/50 hover:bg-neutral-800/75 border border-white/5 text-center transition-colors cursor-pointer"
                            >
                                <div className="w-full aspect-square rounded-full overflow-hidden bg-neutral-800 flex items-center justify-center shadow-lg">
                                    {artist.imageUrl ? (
                                        <img
                                            src={artist.imageUrl}
                                            alt={artist.name}
                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                        />
                                    ) : (
                                        <User className="w-10 h-10 text-neutral-500" />
                                    )}
                                </div>
                                <div className="min-w-0 w-full">
                                    <p className="text-sm font-semibold text-white truncate">{artist.name}</p>
                                    <p className="text-xs text-neutral-400">Artist</p>
                                </div>
                            </button>
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}

export default HomeView;
