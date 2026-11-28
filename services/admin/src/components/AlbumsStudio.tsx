import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Track } from "@matify/types";
import { Disc3, ImagePlus, Save, Search } from "lucide-react";
import { bulkUpdateAlbum, uploadTrackCover } from "../api/admin.ts";

interface AlbumsStudioProps {
    tracks: Track[];
    onRefresh: () => void;
}

export function AlbumsStudio({ tracks, onRefresh }: AlbumsStudioProps) {
    const [query, setQuery] = useState("");
    const [selectedAlbum, setSelectedAlbum] = useState<string | null>(null);
    const [albumNameInput, setAlbumNameInput] = useState("");
    const [saving, setSaving] = useState(false);
    const coverInputRef = useRef<HTMLInputElement>(null);

    const albums = useMemo(() => {
        const map = new Map<string, Track[]>();
        for (const t of tracks) {
            const name = t.album || "Unknown Album";
            const list = map.get(name) ?? [];
            list.push(t);
            map.set(name, list);
        }
        return Array.from(map.entries()).map(([name, items]) => ({
            name,
            tracks: items,
            coverUrl: items.find((i) => i.coverUrl)?.coverUrl ?? null,
            artist: items[0]?.artist ?? "Unknown",
        }));
    }, [tracks]);

    const filtered = albums.filter((a) =>
        a.name.toLowerCase().includes(query.trim().toLowerCase())
    );

    const active = albums.find((a) => a.name === selectedAlbum) ?? filtered[0] ?? null;

    useEffect(() => {
        if (active) setAlbumNameInput(active.name);
    }, [active?.name]);

    const handleRename = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!active || !albumNameInput.trim() || albumNameInput.trim() === active.name) return;
        setSaving(true);
        try {
            await bulkUpdateAlbum(active.name, { newAlbum: albumNameInput.trim() });
            setSelectedAlbum(albumNameInput.trim());
            onRefresh();
        } finally {
            setSaving(false);
        }
    };

    const handleAlbumCover = async (file?: File) => {
        if (!file || !active || active.tracks.length === 0) return;
        const coverUrl = await uploadTrackCover(active.tracks[0].id, file);
        await bulkUpdateAlbum(active.name, { coverUrl });
        onRefresh();
    };

    return (
        <div className="grid grid-cols-[360px_1fr] gap-6 h-[calc(100vh-140px)] min-h-[540px]">
            <div className="flex flex-col rounded-2xl border border-white/10 bg-neutral-900/50 overflow-hidden">
                <div className="p-3 border-b border-white/10">
                    <div className="relative">
                        <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search albums..."
                            className="w-full pl-9 pr-3 py-2 rounded-xl bg-neutral-950 border border-white/10 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-emerald-400"
                        />
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-white/5">
                    {filtered.map((album) => {
                        const isSelected = active?.name === album.name;
                        return (
                            <button
                                key={album.name}
                                type="button"
                                onClick={() => setSelectedAlbum(album.name)}
                                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                                    isSelected ? "bg-emerald-500/15" : "hover:bg-white/5"
                                }`}
                            >
                                {album.coverUrl ? (
                                    <img src={album.coverUrl} alt={album.name} className="w-10 h-10 shrink-0 rounded object-cover" />
                                ) : (
                                    <div className="w-10 h-10 shrink-0 rounded bg-neutral-800 flex items-center justify-center text-neutral-500">
                                        <Disc3 className="w-5 h-5" />
                                    </div>
                                )}
                                <div className="min-w-0 flex-1">
                                    <p className={`text-sm font-medium truncate ${isSelected ? "text-emerald-300" : "text-white"}`}>
                                        {album.name}
                                    </p>
                                    <p className="text-xs text-neutral-400 truncate">
                                        {album.artist} • {album.tracks.length} tracks
                                    </p>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>

            {active ? (
                <div className="flex flex-col gap-6 rounded-2xl border border-white/10 bg-neutral-900/50 p-6 overflow-y-auto">
                    <div className="flex items-center gap-6">
                        <div className="w-36 h-36 shrink-0 rounded-xl overflow-hidden bg-neutral-800 border border-white/10">
                            {active.coverUrl && (
                                <img src={active.coverUrl} alt={active.name} className="w-full h-full object-cover" />
                            )}
                        </div>
                        <div className="flex flex-col gap-3 flex-1">
                            <h2 className="text-2xl font-bold text-white">{active.name}</h2>
                            <p className="text-sm text-neutral-400">
                                {active.artist} • {active.tracks.length} tracks
                            </p>
                            <button
                                type="button"
                                onClick={() => coverInputRef.current?.click()}
                                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-white w-fit cursor-pointer"
                            >
                                <ImagePlus className="w-4 h-4" />
                                Replace Album Cover (All Tracks)
                            </button>
                            <input
                                ref={coverInputRef}
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleAlbumCover(e.target.files?.[0])}
                                className="hidden"
                            />
                        </div>
                    </div>

                    <form onSubmit={handleRename} className="flex items-end gap-3">
                        <label className="flex flex-col gap-1.5 text-xs flex-1 max-w-md">
                            <span className="text-neutral-400 font-medium">Album Name (Bulk Rename)</span>
                            <input
                                type="text"
                                value={albumNameInput}
                                onChange={(e) => setAlbumNameInput(e.target.value)}
                                className="px-3.5 py-2 rounded-lg bg-neutral-950 border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-400"
                            />
                        </label>
                        <button
                            type="submit"
                            disabled={saving}
                            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-sm font-semibold cursor-pointer"
                        >
                            <Save className="w-4 h-4" />
                            Save
                        </button>
                    </form>

                    <div className="flex flex-col gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                            Tracks in Album
                        </h3>
                        <div className="divide-y divide-white/5 rounded-xl border border-white/10 bg-neutral-950/60">
                            {active.tracks.map((track, idx) => (
                                <div key={track.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                                    <span className="text-neutral-300">
                                        <span className="text-neutral-500 mr-3 tabular-nums">
                                            {track.trackNumber ?? idx + 1}
                                        </span>
                                        {track.title}
                                    </span>
                                    <span className="text-xs text-neutral-500">{track.artist}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            ) : (
                <div className="flex items-center justify-center rounded-2xl border border-white/10 bg-neutral-900/50 text-sm text-neutral-500">
                    No albums found
                </div>
            )}
        </div>
    );
}
