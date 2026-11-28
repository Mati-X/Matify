import { useCallback, useEffect, useState } from "react";
import type { Track } from "@matify/types";
import { LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { getTracks } from "./api/admin.ts";
import { AdminLogin } from "./components/AdminLogin.tsx";
import { AlbumsStudio } from "./components/AlbumsStudio.tsx";
import { ArtistsStudio } from "./components/ArtistsStudio.tsx";
import { OfficialPlaylistsStudio } from "./components/OfficialPlaylistsStudio.tsx";
import { TracksStudio } from "./components/TracksStudio.tsx";
import { TrackUploadPanel } from "./components/TrackUploadPanel.tsx";
import { useAdminAuthStore } from "./store/useAdminAuthStore.ts";

type StudioTab = "tracks" | "albums" | "artists" | "playlists" | "upload";

const TABS: { id: StudioTab; label: string }[] = [
    { id: "tracks", label: "Tracks" },
    { id: "albums", label: "Albums" },
    { id: "artists", label: "Artists" },
    { id: "playlists", label: "Official Playlists" },
    { id: "upload", label: "Upload" },
];

export default function App() {
    const token = useAdminAuthStore((s) => s.token);
    const user = useAdminAuthStore((s) => s.user);
    const logout = useAdminAuthStore((s) => s.logout);

    const [activeTab, setActiveTab] = useState<StudioTab>("tracks");
    const [tracks, setTracks] = useState<Track[]>([]);
    const [loading, setLoading] = useState(false);

    const loadCatalog = useCallback(async () => {
        setLoading(true);
        try {
            const data = await getTracks();
            setTracks(data);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (token && user?.role === "admin") {
            loadCatalog();
        }
    }, [token, user?.role, loadCatalog]);

    if (!token || user?.role !== "admin") {
        return <AdminLogin />;
    }

    return (
        <div className="min-h-screen bg-neutral-950 text-white">
            <header className="sticky top-0 z-20 border-b border-white/10 bg-neutral-950/90 backdrop-blur-md">
                <div className="max-w-[1440px] mx-auto px-6 py-3.5 flex items-center justify-between gap-6">
                    <div className="flex items-center gap-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
                                <ShieldCheck className="w-5 h-5" />
                            </div>
                            <span className="text-lg font-bold tracking-tight">Matify Studio</span>
                        </div>

                        <nav className="flex items-center gap-1">
                            {TABS.map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                                        activeTab === tab.id
                                            ? "bg-white/10 text-white"
                                            : "text-neutral-400 hover:text-white"
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </nav>
                    </div>

                    <div className="flex items-center gap-4">
                        <button
                            type="button"
                            onClick={loadCatalog}
                            className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-neutral-900 border border-white/10 text-xs font-medium text-neutral-300 hover:text-white cursor-pointer"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                            Refresh
                        </button>
                        <span className="text-sm text-neutral-300">{user.username}</span>
                        <button
                            type="button"
                            onClick={logout}
                            className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 cursor-pointer"
                            title="Log out"
                        >
                            <LogOut className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </header>

            <main className="max-w-[1440px] mx-auto px-6 py-6">
                {activeTab === "tracks" && <TracksStudio tracks={tracks} onRefresh={loadCatalog} />}
                {activeTab === "albums" && <AlbumsStudio tracks={tracks} onRefresh={loadCatalog} />}
                {activeTab === "artists" && <ArtistsStudio tracks={tracks} onRefresh={loadCatalog} />}
                {activeTab === "playlists" && <OfficialPlaylistsStudio allTracks={tracks} />}
                {activeTab === "upload" && <TrackUploadPanel onUploaded={loadCatalog} />}
            </main>
        </div>
    );
}
