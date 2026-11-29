import { useCallback, useEffect, useMemo, useState } from "react";
import type { Track } from "@matify/types";
import { Disc3, ListMusic, LogOut, Mic2, Music2, RefreshCw, Upload } from "lucide-react";
import { getOfficialPlaylists, getTracks } from "./api/admin.ts";
import { AdminLogin } from "./components/AdminLogin.tsx";
import { AlbumsStudio } from "./components/AlbumsStudio.tsx";
import { ArtistsStudio } from "./components/ArtistsStudio.tsx";
import { OfficialPlaylistsStudio } from "./components/OfficialPlaylistsStudio.tsx";
import { TracksStudio } from "./components/TracksStudio.tsx";
import { TrackUploadPanel } from "./components/TrackUploadPanel.tsx";
import { useAdminAuthStore } from "./store/useAdminAuthStore.ts";

type StudioTab = "tracks" | "albums" | "artists" | "playlists" | "upload";

function parseArtistNames(artist?: string | null): string[] {
    if (!artist) return [];
    return artist
        .split(/\s*(?:,|feat\.?|ft\.?|&)\s*/i)
        .map((n) => n.trim())
        .filter(Boolean);
}

export default function App() {
    const token = useAdminAuthStore((s) => s.token);
    const user = useAdminAuthStore((s) => s.user);
    const logout = useAdminAuthStore((s) => s.logout);

    const [activeTab, setActiveTab] = useState<StudioTab>("tracks");
    const [tracks, setTracks] = useState<Track[]>([]);
    const [playlistCount, setPlaylistCount] = useState<number>(0);
    const [loading, setLoading] = useState(false);

    const loadCatalog = useCallback(async () => {
        setLoading(true);
        try {
            const [trackData, playlistsData] = await Promise.all([
                getTracks(),
                getOfficialPlaylists().catch(() => []),
            ]);
            setTracks(trackData);
            setPlaylistCount(playlistsData.length);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (token && user?.role === "admin") {
            loadCatalog();
        }
    }, [token, user?.role, loadCatalog]);

    const counts = useMemo(() => {
        const albums = new Set<string>();
        const artists = new Set<string>();
        for (const t of tracks) {
            albums.add(t.album || "Unknown Album");
            const parsed = parseArtistNames(t.artist);
            if (parsed.length === 0) {
                artists.add("Unknown Artist");
            } else {
                for (const a of parsed) artists.add(a);
            }
        }
        return {
            tracks: tracks.length,
            albums: albums.size,
            artists: artists.size,
            playlists: playlistCount,
        };
    }, [tracks, playlistCount]);

    if (!token || user?.role !== "admin") {
        return <AdminLogin />;
    }

    const navGroups = [
        {
            heading: "Catalog",
            items: [
                { id: "tracks" as const, label: "Tracks", icon: Music2, count: counts.tracks },
                { id: "albums" as const, label: "Albums", icon: Disc3, count: counts.albums },
                { id: "artists" as const, label: "Artists", icon: Mic2, count: counts.artists },
            ],
        },
        {
            heading: "Editorial",
            items: [
                { id: "playlists" as const, label: "Official Playlists", icon: ListMusic, count: counts.playlists },
            ],
        },
        {
            heading: "Ingestion",
            items: [
                { id: "upload" as const, label: "Upload Audio", icon: Upload },
            ],
        },
    ];

    return (
        <div className="h-dvh flex bg-[#09090b] text-zinc-100 overflow-hidden">
            <aside className="w-56 shrink-0 border-r border-zinc-800/80 bg-[#0c0c0e] flex flex-col justify-between">
                <div>
                    <div className="h-12 px-4 border-b border-zinc-800/80 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold tracking-tight text-zinc-100">Matify</span>
                            <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                                Admin
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={loadCatalog}
                            title="Refresh catalog"
                            aria-label="Refresh catalog"
                            className="rounded p-1 text-zinc-500 hover:bg-zinc-800/70 hover:text-zinc-200 transition-colors cursor-pointer"
                        >
                            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-zinc-200" : ""}`} />
                        </button>
                    </div>

                    <nav aria-label="Workspace sections" className="p-2.5 space-y-5">
                        {navGroups.map((group) => (
                            <div key={group.heading}>
                                <div className="px-2 pb-1.5 text-[11px] font-medium text-zinc-500">
                                    {group.heading}
                                </div>
                                <div className="space-y-0.5">
                                    {group.items.map((item) => {
                                        const Icon = item.icon;
                                        const active = activeTab === item.id;
                                        return (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onClick={() => setActiveTab(item.id)}
                                                className={`w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                                    active
                                                        ? "bg-zinc-800/80 text-zinc-100"
                                                        : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                                                }`}
                                            >
                                                <span className="flex items-center gap-2 truncate">
                                                    <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? "text-zinc-100" : "text-zinc-500"}`} />
                                                    <span className="truncate">{item.label}</span>
                                                </span>
                                                {item.count !== undefined && (
                                                    <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                                                        {item.count}
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </nav>
                </div>

                <div className="border-t border-zinc-800/80 p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-zinc-200">{user.username}</p>
                        <p className="truncate font-mono text-[10px] text-zinc-500">{user.email}</p>
                    </div>
                    <button
                        type="button"
                        onClick={logout}
                        title="Sign out"
                        aria-label="Sign out"
                        className="shrink-0 rounded p-1.5 text-zinc-500 hover:bg-zinc-800/70 hover:text-zinc-200 transition-colors cursor-pointer"
                    >
                        <LogOut className="h-3.5 w-3.5" />
                    </button>
                </div>
            </aside>

            <main className="flex-1 min-w-0 h-full overflow-hidden bg-[#09090b]">
                {activeTab === "tracks" && <TracksStudio tracks={tracks} onRefresh={loadCatalog} />}
                {activeTab === "albums" && <AlbumsStudio tracks={tracks} onRefresh={loadCatalog} />}
                {activeTab === "artists" && <ArtistsStudio tracks={tracks} onRefresh={loadCatalog} />}
                {activeTab === "playlists" && (
                    <OfficialPlaylistsStudio allTracks={tracks} onChanged={loadCatalog} />
                )}
                {activeTab === "upload" && <TrackUploadPanel onUploaded={loadCatalog} />}
            </main>
        </div>
    );
}
