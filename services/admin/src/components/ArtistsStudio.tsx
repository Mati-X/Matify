import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Track } from "@matify/types";
import { Check, ImagePlus, Search, User } from "lucide-react";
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

function formatDuration(ms?: number | null): string {
    if (!ms) return "—";
    const totalSec = Math.floor(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, "0")}`;
}

export function ArtistsStudio({ tracks, onRefresh }: ArtistsStudioProps) {
    const [query, setQuery] = useState("");
    const [selectedArtist, setSelectedArtist] = useState<string | null>(null);
    const [artistNameInput, setArtistNameInput] = useState("");
    const [artistImages, setArtistImages] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const [uploadingImage, setUploadingImage] = useState(false);
    const [statusMsg, setStatusMsg] = useState<string | null>(null);

    const imageInputRef = useRef<HTMLInputElement>(null);
    const searchId = useId();
    const renameId = useId();
    const formId = useId();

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

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return artists;
        return artists.filter((a) => a.name.toLowerCase().includes(q));
    }, [artists, query]);

    const active = artists.find((a) => a.name === selectedArtist) ?? filtered[0] ?? null;

    useEffect(() => {
        if (active) {
            setArtistNameInput(active.name);
            setStatusMsg(null);
        }
    }, [active?.name]);

    const showFeedback = (msg: string) => {
        setStatusMsg(msg);
        window.setTimeout(() => {
            setStatusMsg((cur) => (cur === msg ? null : cur));
        }, 2500);
    };

    const handleRename = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!active || !artistNameInput.trim() || artistNameInput.trim() === active.name) return;
        setSaving(true);
        try {
            const nextName = artistNameInput.trim();
            await bulkUpdateArtist(active.name, nextName);
            setSelectedArtist(nextName);
            loadArtistImages();
            onRefresh();
            showFeedback("Artist renamed");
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
            showFeedback("Photo updated");
        } finally {
            setUploadingImage(false);
            e.target.value = "";
        }
    };

    const isDirty = Boolean(active && artistNameInput.trim() && artistNameInput.trim() !== active.name);

    return (
        <div className="grid grid-cols-[360px_1fr] h-full overflow-hidden">
            <div className="flex flex-col h-full border-r border-zinc-800/80 bg-[#09090b] overflow-hidden">
                <search className="h-12 shrink-0 px-3 border-b border-zinc-800/80 flex items-center justify-between gap-2">
                    <div className="relative flex-1 flex items-center">
                        <label htmlFor={searchId} className="visually-hidden">
                            Filter artists
                        </label>
                        <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-2.5 pointer-events-none" />
                        <input
                            id={searchId}
                            name="q"
                            type="search"
                            autoCorrect="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Filter artists..."
                            className="h-8 w-full rounded-md border border-zinc-800 bg-[#0c0c0e] pl-8 pr-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600"
                        />
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
                        {filtered.length}/{artists.length}
                    </span>
                </search>

                <div className="studio-scroll flex-1 overflow-y-auto divide-y divide-zinc-800/50">
                    {filtered.map((artist) => {
                        const isSelected = active?.name === artist.name;
                        const imgUrl = artistImages[artist.name];
                        return (
                            <button
                                key={artist.name}
                                type="button"
                                onClick={() => setSelectedArtist(artist.name)}
                                className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors cursor-pointer ${
                                    isSelected
                                        ? "bg-zinc-800/75 text-zinc-100"
                                        : "hover:bg-zinc-900/70 text-zinc-300"
                                }`}
                            >
                                <div className="h-8 w-8 shrink-0 rounded-full bg-zinc-900 border border-zinc-800 overflow-hidden flex items-center justify-center text-zinc-500">
                                    {imgUrl ? (
                                        <img src={imgUrl} alt="" className="h-full w-full object-cover" />
                                    ) : (
                                        <User className="h-3.5 w-3.5" />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="truncate text-xs font-medium text-zinc-100">
                                            {artist.name}
                                        </p>
                                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-500">
                                            {artist.tracks.length}
                                        </span>
                                    </div>
                                    <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                                        {artist.albumsCount} {artist.albumsCount === 1 ? "album" : "albums"}
                                    </p>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>

            {active ? (
                <div className="flex flex-col h-full overflow-hidden bg-[#09090b]">
                    <header className="h-12 shrink-0 px-6 border-b border-zinc-800/80 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs text-zinc-500">Artists</span>
                            <span className="text-xs text-zinc-700">/</span>
                            <h1 className="truncate text-xs font-semibold text-zinc-100">
                                {active.name}
                            </h1>
                            {isDirty && (
                                <span className="ml-1 rounded border border-amber-800/60 bg-amber-950/40 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                                    Unsaved
                                </span>
                            )}
                            <span
                                role="status"
                                aria-live="polite"
                                className={`ml-1 inline-flex items-center gap-1 text-xs text-zinc-400 transition-opacity ${
                                    statusMsg ? "opacity-100" : "opacity-0"
                                }`}
                            >
                                <Check className="h-3 w-3 text-zinc-300" />
                                {statusMsg ?? ""}
                            </span>
                        </div>

                        <button
                            type="submit"
                            form={formId}
                            disabled={saving || !isDirty}
                            className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
                        >
                            {saving ? "Saving..." : "Save rename"}
                        </button>
                    </header>

                    <div className="studio-scroll flex-1 overflow-y-auto p-6">
                        <div className="max-w-3xl space-y-6">
                            <section className="flex items-center gap-5 pb-6 border-b border-zinc-800/80">
                                <div className="h-20 w-20 shrink-0 rounded-full overflow-hidden bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-600">
                                    {artistImages[active.name] ? (
                                        <img
                                            src={artistImages[active.name]}
                                            alt={active.name}
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <User className="h-8 w-8" />
                                    )}
                                </div>

                                <div className="flex-1 min-w-0 space-y-2.5">
                                    <div>
                                        <h2 className="text-base font-semibold text-zinc-100 truncate">
                                            {active.name}
                                        </h2>
                                        <p className="mt-0.5 text-xs text-zinc-400">
                                            {active.albumsCount} {active.albumsCount === 1 ? "album" : "albums"} ·{" "}
                                            {active.tracks.length} {active.tracks.length === 1 ? "track" : "tracks"}
                                        </p>
                                    </div>

                                    <div>
                                        <button
                                            type="button"
                                            disabled={uploadingImage}
                                            onClick={() => imageInputRef.current?.click()}
                                            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
                                        >
                                            <ImagePlus className="h-3.5 w-3.5 text-zinc-400" />
                                            {uploadingImage ? "Uploading..." : "Upload artist photo"}
                                        </button>
                                        <input
                                            ref={imageInputRef}
                                            type="file"
                                            accept="image/*"
                                            tabIndex={-1}
                                            onChange={handleImageUpload}
                                            className="visually-hidden"
                                        />
                                    </div>
                                </div>
                            </section>

                            <form id={formId} onSubmit={handleRename} className="max-w-md flex flex-col gap-1.5">
                                <label htmlFor={renameId} className="text-xs font-medium text-zinc-300">
                                    Artist name{" "}
                                    <span className="font-normal text-zinc-500">
                                        (updates solo & multi-artist credits)
                                    </span>
                                </label>
                                <input
                                    id={renameId}
                                    name="artistName"
                                    type="text"
                                    required
                                    value={artistNameInput}
                                    onChange={(e) => setArtistNameInput(e.target.value)}
                                    className="h-9 rounded-md border border-zinc-800 bg-[#0c0c0e] px-3 text-xs text-zinc-100 focus:border-zinc-500"
                                />
                            </form>

                            <section className="space-y-2">
                                <h3 className="text-xs font-medium text-zinc-400">Catalog appearances</h3>
                                <div className="rounded-md border border-zinc-800/80 bg-[#0c0c0e] overflow-hidden">
                                    <table className="w-full text-left border-collapse">
                                        <thead>
                                            <tr className="border-b border-zinc-800/80 text-[11px] font-medium text-zinc-500">
                                                <th className="py-2 pl-3 pr-2">Title</th>
                                                <th className="py-2 px-2">Album</th>
                                                <th className="w-24 py-2 px-2">Role</th>
                                                <th className="w-16 py-2 pl-2 pr-3 text-right font-mono">Time</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-zinc-800/50 text-xs">
                                            {active.tracks.map((track) => {
                                                const isPrimary = parseArtists(track.artist)[0] === active.name;
                                                return (
                                                    <tr key={track.id} className="hover:bg-zinc-900/50">
                                                        <td className="py-2 pl-3 pr-2 font-medium text-zinc-200">
                                                            {track.title}
                                                        </td>
                                                        <td className="py-2 px-2 text-zinc-400">
                                                            {track.album ?? "—"}
                                                        </td>
                                                        <td className="py-2 px-2">
                                                            <span
                                                                className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                                                                    isPrimary
                                                                        ? "bg-zinc-800 text-zinc-200"
                                                                        : "bg-zinc-900 text-zinc-500 border border-zinc-800"
                                                                }`}
                                                            >
                                                                {isPrimary ? "Primary" : "Featured"}
                                                            </span>
                                                        </td>
                                                        <td className="py-2 pl-2 pr-3 text-right font-mono text-[11px] tabular-nums text-zinc-500">
                                                            {formatDuration(track.durationMs)}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="flex items-center justify-center h-full text-xs text-zinc-500">
                    No artists in catalog
                </div>
            )}
        </div>
    );
}
