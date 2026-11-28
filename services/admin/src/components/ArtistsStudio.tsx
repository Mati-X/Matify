import React, { useEffect, useMemo, useState } from "react";
import type { Track } from "@matify/types";
import { ImagePlus, Save, Search, User } from "lucide-react";
import { bulkUpdateArtist, getArtists, uploadArtistImage } from "../api/admin.ts";

interface ArtistsStudioProps {
    tracks: Track[];
    onRefresh: () => void;
}

function parseArtists(artist?: string | null): string[] {
    if (!artist) return [];
    return artist
        .split(/\s*(?:,|feat\.?|ft\.?|&)\s*/i)
        .map((name) => name.trim())
        .filter(Boolean);
}

export function ArtistsStudio({ tracks, onRefresh }: ArtistsStudioProps) {
    const [query, setQuery] = useState("");
    const [selectedArtist, setSelectedArtist] = useState<string | null>(null);
    const [artistNameInput, setArtistNameInput] = useState("");
    const [artistImages, setArtistImages] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const [uploadingImage, setUploadingImage] = useState(false);

    const loadArtistImages = () => {
        getArtists()
            .then((list) => {
                const next: Record<string, string> = {};
                for (const a of list) {
                    if (a.imageUrl) next[a.name] = a.imageUrl;
                }
                setArtistImages(next);
            })
            .catch(() => {});
    };

    useEffect(() => {
        loadArtistImages();
    }, [tracks.length]);

    const artists = useMemo(() => {
        const map = new Map<string, Track[]>();
        for (const t of tracks) {
            const parsed = parseArtists(t.artist);
            const names = parsed.length > 0 ? parsed : ["Unknown Artist"];
            for (const name of names) {
                const list = map.get(name) ?? [];
                if (!list.some((existing) => existing.id === t.id)) {
                    list.push(t);
                }
                map.set(name, list);
            }
        }
        return Array.from(map.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([name, items]) => ({
                name,
                tracks: items,
                albumsCount: new Set(items.map((i) => i.album).filter(Boolean)).size,
            }));
    }, [tracks]);

    const filtered = artists.filter((a) =>
        a.name.toLowerCase().includes(query.trim().toLowerCase())
    );

    const active = artists.find((a) => a.name === selectedArtist) ?? filtered[0] ?? null;

    useEffect(() => {
        if (active) setArtistNameInput(active.name);
    }, [active?.name]);

    const handleRename = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!active || !artistNameInput.trim() || artistNameInput.trim() === active.name) return;
        setSaving(true);
        try {
            await bulkUpdateArtist(active.name, artistNameInput.trim());
            setSelectedArtist(artistNameInput.trim());
            loadArtistImages();
            onRefresh();
        } finally {
            setSaving(false);
        }
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !active) return;
        setUploadingImage(true);
        try {
            const url = await uploadArtistImage(active.name, file);
            setArtistImages((prev) => ({ ...prev, [active.name]: url }));
        } finally {
            setUploadingImage(false);
            e.target.value = "";
        }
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
                            placeholder="Search artists..."
                            className="w-full pl-9 pr-3 py-2 rounded-xl bg-neutral-950 border border-white/10 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-emerald-400"
                        />
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-white/5">
                    {filtered.map((artist) => {
                        const isSelected = active?.name === artist.name;
                        return (
                            <button
                                key={artist.name}
                                type="button"
                                onClick={() => setSelectedArtist(artist.name)}
                                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                                    isSelected ? "bg-emerald-500/15" : "hover:bg-white/5"
                                }`}
                            >
                                <div className="w-10 h-10 shrink-0 rounded-full bg-neutral-800 overflow-hidden flex items-center justify-center text-neutral-400">
                                    {artistImages[artist.name] ? (
                                        <img
                                            src={artistImages[artist.name]}
                                            alt={artist.name}
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <User className="w-5 h-5" />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className={`text-sm font-medium truncate ${isSelected ? "text-emerald-300" : "text-white"}`}>
                                        {artist.name}
                                    </p>
                                    <p className="text-xs text-neutral-400">
                                        {artist.albumsCount} albums • {artist.tracks.length} tracks
                                    </p>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>

            {active ? (
                <div className="flex flex-col gap-6 rounded-2xl border border-white/10 bg-neutral-900/50 p-6 overflow-y-auto">
                    <div className="flex items-center gap-5">
                        <div className="w-24 h-24 shrink-0 rounded-full bg-neutral-800 border border-white/10 overflow-hidden flex items-center justify-center text-neutral-400">
                            {artistImages[active.name] ? (
                                <img
                                    src={artistImages[active.name]}
                                    alt={active.name}
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                <User className="w-10 h-10" />
                            )}
                        </div>
                        <div className="flex-1 min-w-0">
                            <h2 className="text-2xl font-bold text-white truncate">{active.name}</h2>
                            <p className="text-sm text-neutral-400 mt-1">
                                {active.albumsCount} albums • {active.tracks.length} tracks
                            </p>
                            <label className="inline-flex items-center gap-2 mt-3 px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer transition-colors">
                                <ImagePlus className="w-3.5 h-3.5" />
                                {uploadingImage ? "Uploading..." : "Upload Artist Photo"}
                                <input
                                    type="file"
                                    accept="image/*"
                                    onChange={handleImageUpload}
                                    disabled={uploadingImage}
                                    className="hidden"
                                />
                            </label>
                        </div>
                    </div>

                    <form onSubmit={handleRename} className="flex items-end gap-3">
                        <label className="flex flex-col gap-1.5 text-xs flex-1 max-w-md">
                            <span className="text-neutral-400 font-medium">Artist Name (Bulk Rename)</span>
                            <input
                                type="text"
                                value={artistNameInput}
                                onChange={(e) => setArtistNameInput(e.target.value)}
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

                    <div className="divide-y divide-white/5 rounded-xl border border-white/10 bg-neutral-950/60">
                        {active.tracks.map((track) => (
                            <div key={track.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                                <span className="text-white">{track.title}</span>
                                <span className="text-xs text-neutral-500">{track.album ?? "—"}</span>
                            </div>
                        ))}
                    </div>
                </div>
            ) : (
                <div className="flex items-center justify-center rounded-2xl border border-white/10 bg-neutral-900/50 text-sm text-neutral-500">
                    No artists found
                </div>
            )}
        </div>
    );
}
