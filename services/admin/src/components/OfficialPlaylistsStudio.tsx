import React, { useEffect, useId, useMemo, useState } from "react";
import type { Playlist, Track } from "@matify/types";
import { ListMusic, Plus, Search, Trash2, X } from "lucide-react";
import {
    addTrackToPlaylist,
    createOfficialPlaylist,
    deletePlaylist,
    getOfficialPlaylists,
    getPlaylistDetail,
    type PlaylistEntry,
    removeEntryFromPlaylist,
} from "../api/admin.ts";
import { ConfirmDialog } from "./ConfirmDialog.tsx";

interface OfficialPlaylistsStudioProps {
    allTracks: Track[];
    onChanged?: () => void;
}

export function OfficialPlaylistsStudio({ allTracks, onChanged }: OfficialPlaylistsStudioProps) {
    const [playlists, setPlaylists] = useState<Playlist[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [entries, setEntries] = useState<PlaylistEntry[]>([]);
    const [newTitle, setNewTitle] = useState("");
    const [newDesc, setNewDesc] = useState("");
    const [trackQuery, setTrackQuery] = useState("");
    const [creating, setCreating] = useState(false);
    const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

    const newTitleId = useId();
    const newDescId = useId();
    const trackSearchId = useId();

    const loadOfficial = async () => {
        const data = await getOfficialPlaylists();
        setPlaylists(data);
    };

    const loadDetail = async (id: string) => {
        const detail = await getPlaylistDetail(id);
        setEntries(detail.tracks);
    };

    useEffect(() => {
        loadOfficial();
    }, []);

    const selected = playlists.find((p) => p.id === selectedId) ?? playlists[0] ?? null;

    useEffect(() => {
        if (selected) {
            loadDetail(selected.id);
        } else {
            setEntries([]);
        }
    }, [selected?.id]);

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTitle.trim()) return;
        setCreating(true);
        try {
            const created = await createOfficialPlaylist(newTitle.trim(), newDesc.trim() || undefined);
            setNewTitle("");
            setNewDesc("");
            await loadOfficial();
            setSelectedId(created.id);
            onChanged?.();
        } finally {
            setCreating(false);
        }
    };

    const executeDelete = async () => {
        if (!selected) return;
        await deletePlaylist(selected.id);
        setSelectedId(null);
        await loadOfficial();
        onChanged?.();
    };

    const handleAddTrack = async (trackId: string) => {
        if (!selected) return;
        await addTrackToPlaylist(selected.id, trackId, entries.length + 1);
        await loadDetail(selected.id);
    };

    const handleRemoveEntry = async (entryId: string) => {
        if (!selected) return;
        await removeEntryFromPlaylist(selected.id, entryId);
        await loadDetail(selected.id);
    };

    const existingTrackIds = useMemo(() => new Set(entries.map((e) => e.track.id)), [entries]);

    const matchingTracks = useMemo(() => {
        const q = trackQuery.trim().toLowerCase();
        if (!q) return [];
        return allTracks
            .filter(
                (t) =>
                    !existingTrackIds.has(t.id) &&
                    (t.title.toLowerCase().includes(q) ||
                        (t.artist ?? "").toLowerCase().includes(q) ||
                        (t.album ?? "").toLowerCase().includes(q))
            )
            .slice(0, 8);
    }, [allTracks, trackQuery, existingTrackIds]);

    return (
        <div className="grid grid-cols-[360px_1fr] h-full overflow-hidden">
            <div className="flex flex-col h-full border-r border-zinc-800/80 bg-[#09090b] overflow-hidden">
                <form
                    onSubmit={handleCreate}
                    className="p-3 border-b border-zinc-800/80 bg-[#0c0c0e] space-y-2"
                >
                    <div className="flex flex-col gap-1">
                        <label htmlFor={newTitleId} className="text-[11px] font-medium text-zinc-400">
                            New official playlist
                        </label>
                        <input
                            id={newTitleId}
                            name="title"
                            type="text"
                            required
                            value={newTitle}
                            onChange={(e) => setNewTitle(e.target.value)}
                            placeholder="Playlist title"
                            className="h-8 rounded-md border border-zinc-800 bg-[#09090b] px-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <label htmlFor={newDescId} className="visually-hidden">
                            Playlist description
                        </label>
                        <input
                            id={newDescId}
                            name="description"
                            type="text"
                            value={newDesc}
                            onChange={(e) => setNewDesc(e.target.value)}
                            placeholder="Optional description"
                            className="h-8 flex-1 rounded-md border border-zinc-800 bg-[#09090b] px-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500"
                        />
                        <button
                            type="submit"
                            disabled={creating}
                            className="h-8 inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-50 cursor-pointer"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Create
                        </button>
                    </div>
                </form>

                <div className="studio-scroll flex-1 overflow-y-auto divide-y divide-zinc-800/50">
                    {playlists.map((pl) => {
                        const isSelected = selected?.id === pl.id;
                        return (
                            <button
                                key={pl.id}
                                type="button"
                                onClick={() => setSelectedId(pl.id)}
                                className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors cursor-pointer ${
                                    isSelected
                                        ? "bg-zinc-800/75 text-zinc-100"
                                        : "hover:bg-zinc-900/70 text-zinc-300"
                                }`}
                            >
                                <div className="h-8 w-8 shrink-0 rounded bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400">
                                    <ListMusic className="h-4 w-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-medium text-zinc-100">{pl.title}</p>
                                    <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                                        {pl.description || "Editorial playlist"}
                                    </p>
                                </div>
                            </button>
                        );
                    })}
                    {playlists.length === 0 && (
                        <div className="p-6 text-center text-xs text-zinc-500">
                            No official playlists created
                        </div>
                    )}
                </div>
            </div>

            {selected ? (
                <div className="flex flex-col h-full overflow-hidden bg-[#09090b]">
                    <header className="h-12 shrink-0 px-6 border-b border-zinc-800/80 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs text-zinc-500">Playlists</span>
                            <span className="text-xs text-zinc-700">/</span>
                            <h1 className="truncate text-xs font-semibold text-zinc-100">
                                {selected.title}
                            </h1>
                            <span className="ml-1 font-mono text-[11px] tabular-nums text-zinc-500">
                                ({entries.length})
                            </span>
                        </div>

                        <button
                            type="button"
                            onClick={() => setConfirmDeleteOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-red-400 hover:border-red-900/60 hover:bg-red-950/30 transition-colors cursor-pointer"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete playlist
                        </button>
                    </header>

                    <div className="studio-scroll flex-1 overflow-y-auto p-6">
                        <div className="max-w-3xl space-y-6">
                            {selected.description && (
                                <p className="text-xs text-zinc-400">{selected.description}</p>
                            )}

                            <search className="space-y-2">
                                <label htmlFor={trackSearchId} className="text-xs font-medium text-zinc-300">
                                    Add tracks from catalog
                                </label>
                                <div className="relative flex items-center">
                                    <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 pointer-events-none" />
                                    <input
                                        id={trackSearchId}
                                        name="trackQuery"
                                        type="search"
                                        autoCorrect="off"
                                        autoCapitalize="none"
                                        spellCheck={false}
                                        value={trackQuery}
                                        onChange={(e) => setTrackQuery(e.target.value)}
                                        placeholder="Search by title, artist, or album..."
                                        className="h-9 w-full rounded-md border border-zinc-800 bg-[#0c0c0e] pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500"
                                    />
                                </div>

                                {matchingTracks.length > 0 && (
                                    <div className="rounded-md border border-zinc-800 bg-[#0c0c0e] divide-y divide-zinc-800/60">
                                        {matchingTracks.map((t) => (
                                            <div
                                                key={t.id}
                                                className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <span className="font-medium text-zinc-200">{t.title}</span>
                                                    <span className="ml-2 text-zinc-500">
                                                        {t.artist ?? "Unknown"}
                                                    </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => handleAddTrack(t.id)}
                                                    className="shrink-0 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                                                >
                                                    Add
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </search>

                            <section className="space-y-2">
                                <h2 className="text-xs font-medium text-zinc-400">Playlist entries</h2>
                                <div className="rounded-md border border-zinc-800/80 bg-[#0c0c0e] overflow-hidden">
                                    {entries.length > 0 ? (
                                        <table className="w-full text-left border-collapse">
                                            <thead>
                                                <tr className="border-b border-zinc-800/80 text-[11px] font-medium text-zinc-500">
                                                    <th className="w-12 py-2 pl-3 pr-2 font-mono">#</th>
                                                    <th className="py-2 px-2">Title</th>
                                                    <th className="py-2 px-2">Artist</th>
                                                    <th className="py-2 px-2">Album</th>
                                                    <th className="w-12 py-2 pr-3 text-right">
                                                        <span className="visually-hidden">Remove</span>
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-zinc-800/50 text-xs">
                                                {entries.map((entry, idx) => (
                                                    <tr key={entry.entryId} className="hover:bg-zinc-900/50">
                                                        <td className="py-2 pl-3 pr-2 font-mono text-[11px] tabular-nums text-zinc-500">
                                                            {idx + 1}
                                                        </td>
                                                        <td className="py-2 px-2 font-medium text-zinc-200">
                                                            {entry.track.title}
                                                        </td>
                                                        <td className="py-2 px-2 text-zinc-400">
                                                            {entry.track.artist ?? "—"}
                                                        </td>
                                                        <td className="py-2 px-2 text-zinc-500">
                                                            {entry.track.album ?? "—"}
                                                        </td>
                                                        <td className="py-2 pr-3 text-right">
                                                            <button
                                                                type="button"
                                                                aria-label={`Remove ${entry.track.title}`}
                                                                onClick={() => handleRemoveEntry(entry.entryId)}
                                                                className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-red-400 cursor-pointer"
                                                            >
                                                                <X className="h-3.5 w-3.5" />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    ) : (
                                        <div className="p-6 text-center text-xs text-zinc-500">
                                            Playlist is empty. Search the catalog above to add tracks.
                                        </div>
                                    )}
                                </div>
                            </section>
                        </div>
                    </div>

                    <ConfirmDialog
                        open={confirmDeleteOpen}
                        title="Delete official playlist?"
                        description={`"${selected.title}" will be permanently removed for all listeners. Tracks in the catalog will not be deleted.`}
                        confirmLabel="Delete playlist"
                        onConfirm={executeDelete}
                        onClose={() => setConfirmDeleteOpen(false)}
                    />
                </div>
            ) : (
                <div className="flex items-center justify-center h-full text-xs text-zinc-500">
                    Create or select an official playlist
                </div>
            )}
        </div>
    );
}
