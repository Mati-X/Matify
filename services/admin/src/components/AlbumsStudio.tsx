import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Track } from "@matify/types";
import { Check, Disc3, ImagePlus, Search } from "lucide-react";
import { bulkUpdateAlbum, uploadTrackCover } from "../api/admin.ts";

interface AlbumsStudioProps {
    tracks: Track[];
    onRefresh: () => void;
}

function formatDuration(ms?: number | null): string {
    if (!ms) return "—";
    const totalSec = Math.floor(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, "0")}`;
}

export function AlbumsStudio({ tracks, onRefresh }: AlbumsStudioProps) {
    const [query, setQuery] = useState("");
    const [selectedAlbum, setSelectedAlbum] = useState<string | null>(null);
    const [albumNameInput, setAlbumNameInput] = useState("");
    const [saving, setSaving] = useState(false);
    const [uploadingCover, setUploadingCover] = useState(false);
    const [statusMsg, setStatusMsg] = useState<string | null>(null);
    const coverInputRef = useRef<HTMLInputElement>(null);

    const searchId = useId();
    const renameId = useId();
    const formId = useId();

    const albums = useMemo(() => {
        const map = new Map<string, Track[]>();
        for (const t of tracks) {
            const name = t.album || "Unknown Album";
            const list = map.get(name) ?? [];
            list.push(t);
            map.set(name, list);
        }
        return Array.from(map.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([name, items]) => {
                const sortedTracks = [...items].sort(
                    (a, b) => (a.trackNumber ?? 999) - (b.trackNumber ?? 999)
                );
                const primaryArtist =
                    (sortedTracks[0]?.artist ?? "Unknown Artist").split(",")[0]?.trim() ||
                    "Unknown Artist";
                return {
                    name,
                    tracks: sortedTracks,
                    coverUrl: sortedTracks.find((i) => i.coverUrl)?.coverUrl ?? null,
                    hasMotion: sortedTracks.some((i) => Boolean(i.motion_cover_url)),
                    artist: primaryArtist,
                };
            });
    }, [tracks]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return albums;
        return albums.filter(
            (a) => a.name.toLowerCase().includes(q) || a.artist.toLowerCase().includes(q)
        );
    }, [albums, query]);

    const active = albums.find((a) => a.name === selectedAlbum) ?? filtered[0] ?? null;

    useEffect(() => {
        if (active) {
            setAlbumNameInput(active.name);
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
        if (!active || !albumNameInput.trim() || albumNameInput.trim() === active.name) return;
        setSaving(true);
        try {
            const nextName = albumNameInput.trim();
            await bulkUpdateAlbum(active.name, { newAlbum: nextName });
            setSelectedAlbum(nextName);
            onRefresh();
            showFeedback("Album renamed");
        } finally {
            setSaving(false);
        }
    };

    const handleAlbumCover = async (file?: File) => {
        if (!file || !active || active.tracks.length === 0) return;
        setUploadingCover(true);
        try {
            const coverUrl = await uploadTrackCover(active.tracks[0].id, file);
            await bulkUpdateAlbum(active.name, { coverUrl });
            onRefresh();
            showFeedback("Cover applied to all tracks");
        } finally {
            setUploadingCover(false);
            if (coverInputRef.current) coverInputRef.current.value = "";
        }
    };

    const isDirty = Boolean(active && albumNameInput.trim() && albumNameInput.trim() !== active.name);

    return (
        <div className="grid grid-cols-[360px_1fr] h-full overflow-hidden">
            <div className="flex flex-col h-full border-r border-zinc-800/80 bg-[#09090b] overflow-hidden">
                <search className="h-12 shrink-0 px-3 border-b border-zinc-800/80 flex items-center justify-between gap-2">
                    <div className="relative flex-1 flex items-center">
                        <label htmlFor={searchId} className="visually-hidden">
                            Filter albums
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
                            placeholder="Filter albums..."
                            className="h-8 w-full rounded-md border border-zinc-800 bg-[#0c0c0e] pl-8 pr-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600"
                        />
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
                        {filtered.length}/{albums.length}
                    </span>
                </search>

                <div className="studio-scroll flex-1 overflow-y-auto divide-y divide-zinc-800/50">
                    {filtered.map((album) => {
                        const isSelected = active?.name === album.name;
                        return (
                            <button
                                key={album.name}
                                type="button"
                                onClick={() => setSelectedAlbum(album.name)}
                                className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors cursor-pointer ${
                                    isSelected
                                        ? "bg-zinc-800/75 text-zinc-100"
                                        : "hover:bg-zinc-900/70 text-zinc-300"
                                }`}
                            >
                                {album.coverUrl ? (
                                    <img
                                        src={album.coverUrl}
                                        alt=""
                                        className="h-8 w-8 shrink-0 rounded object-cover bg-zinc-900 border border-zinc-800"
                                    />
                                ) : (
                                    <div className="h-8 w-8 shrink-0 rounded bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-500">
                                        <Disc3 className="h-4 w-4" />
                                    </div>
                                )}
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="truncate text-xs font-medium text-zinc-100">
                                            {album.name}
                                        </p>
                                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-500">
                                            {album.tracks.length} trk
                                        </span>
                                    </div>
                                    <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                                        {album.artist}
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
                            <span className="text-xs text-zinc-500">Albums</span>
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
                            <section className="flex items-start gap-5 pb-6 border-b border-zinc-800/80">
                                <div className="h-24 w-24 shrink-0 rounded-md overflow-hidden bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-600">
                                    {active.coverUrl ? (
                                        <img
                                            src={active.coverUrl}
                                            alt={active.name}
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <Disc3 className="h-8 w-8" />
                                    )}
                                </div>

                                <div className="flex-1 min-w-0 space-y-3">
                                    <div>
                                        <h2 className="text-base font-semibold text-zinc-100 truncate">
                                            {active.name}
                                        </h2>
                                        <p className="mt-0.5 text-xs text-zinc-400">
                                            {active.artist} · {active.tracks.length} tracks
                                            {active.hasMotion ? " · Motion cover active" : ""}
                                        </p>
                                    </div>

                                    <div>
                                        <button
                                            type="button"
                                            disabled={uploadingCover}
                                            onClick={() => coverInputRef.current?.click()}
                                            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
                                        >
                                            <ImagePlus className="h-3.5 w-3.5 text-zinc-400" />
                                            {uploadingCover ? "Uploading..." : "Replace cover for all tracks"}
                                        </button>
                                        <input
                                            ref={coverInputRef}
                                            type="file"
                                            accept="image/*"
                                            tabIndex={-1}
                                            onChange={(e) => handleAlbumCover(e.target.files?.[0])}
                                            className="visually-hidden"
                                        />
                                    </div>
                                </div>
                            </section>

                            <form id={formId} onSubmit={handleRename} className="max-w-md flex flex-col gap-1.5">
                                <label htmlFor={renameId} className="text-xs font-medium text-zinc-300">
                                    Album title <span className="font-normal text-zinc-500">(bulk update)</span>
                                </label>
                                <input
                                    id={renameId}
                                    name="albumName"
                                    type="text"
                                    required
                                    value={albumNameInput}
                                    onChange={(e) => setAlbumNameInput(e.target.value)}
                                    className="h-9 rounded-md border border-zinc-800 bg-[#0c0c0e] px-3 text-xs text-zinc-100 focus:border-zinc-500"
                                />
                            </form>

                            <section className="space-y-2">
                                <h3 className="text-xs font-medium text-zinc-400">Tracklist</h3>
                                <div className="rounded-md border border-zinc-800/80 bg-[#0c0c0e] overflow-hidden">
                                    <table className="w-full text-left border-collapse">
                                        <thead>
                                            <tr className="border-b border-zinc-800/80 text-[11px] font-medium text-zinc-500">
                                                <th className="w-12 py-2 pl-3 pr-2 font-mono">#</th>
                                                <th className="py-2 px-2">Title</th>
                                                <th className="py-2 px-2">Artists</th>
                                                <th className="w-16 py-2 pl-2 pr-3 text-right font-mono">Time</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-zinc-800/50 text-xs">
                                            {active.tracks.map((track, idx) => (
                                                <tr key={track.id} className="hover:bg-zinc-900/50">
                                                    <td className="py-2 pl-3 pr-2 font-mono text-[11px] tabular-nums text-zinc-500">
                                                        {track.trackNumber ?? idx + 1}
                                                    </td>
                                                    <td className="py-2 px-2 font-medium text-zinc-200">
                                                        {track.title}
                                                    </td>
                                                    <td className="py-2 px-2 text-zinc-400">
                                                        {track.artist ?? "—"}
                                                    </td>
                                                    <td className="py-2 pl-2 pr-3 text-right font-mono text-[11px] tabular-nums text-zinc-500">
                                                        {formatDuration(track.durationMs)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="flex items-center justify-center h-full text-xs text-zinc-500">
                    No albums in catalog
                </div>
            )}
        </div>
    );
}
