import React, { useEffect, useState } from "react";
import type { Playlist, Track } from "@matify/types";
import { ListMusic, Plus, Trash2, X } from "lucide-react";
import {
    addTrackToPlaylist,
    createOfficialPlaylist,
    deletePlaylist,
    getOfficialPlaylists,
    getPlaylistDetail,
    type PlaylistEntry,
    removeEntryFromPlaylist,
} from "../api/admin.ts";

interface OfficialPlaylistsStudioProps {
    allTracks: Track[];
}

export function OfficialPlaylistsStudio({ allTracks }: OfficialPlaylistsStudioProps) {
    const [playlists, setPlaylists] = useState<Playlist[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [entries, setEntries] = useState<PlaylistEntry[]>([]);
    const [newTitle, setNewTitle] = useState("");
    const [newDesc, setNewDesc] = useState("");
    const [trackQuery, setTrackQuery] = useState("");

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
        const created = await createOfficialPlaylist(newTitle.trim(), newDesc.trim() || undefined);
        setNewTitle("");
        setNewDesc("");
        await loadOfficial();
        setSelectedId(created.id);
    };

    const handleDelete = async (id: string) => {
        if (!window.confirm("Delete this official playlist?")) return;
        await deletePlaylist(id);
        setSelectedId(null);
        await loadOfficial();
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

    const matchingTracks = trackQuery.trim()
        ? allTracks
              .filter(
                  (t) =>
                      t.title.toLowerCase().includes(trackQuery.toLowerCase()) ||
                      (t.artist ?? "").toLowerCase().includes(trackQuery.toLowerCase())
              )
              .slice(0, 6)
        : [];

    return (
        <div className="grid grid-cols-[360px_1fr] gap-6 h-[calc(100vh-140px)] min-h-[540px]">
            <div className="flex flex-col rounded-2xl border border-white/10 bg-neutral-900/50 overflow-hidden">
                <form onSubmit={handleCreate} className="p-3 border-b border-white/10 flex flex-col gap-2">
                    <input
                        type="text"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder="New official playlist title..."
                        className="px-3 py-2 rounded-xl bg-neutral-950 border border-white/10 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-emerald-400"
                    />
                    <div className="flex gap-2">
                        <input
                            type="text"
                            value={newDesc}
                            onChange={(e) => setNewDesc(e.target.value)}
                            placeholder="Description (optional)"
                            className="flex-1 px-3 py-1.5 rounded-xl bg-neutral-950 border border-white/10 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-emerald-400"
                        />
                        <button
                            type="submit"
                            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-semibold cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Create
                        </button>
                    </div>
                </form>

                <div className="flex-1 overflow-y-auto divide-y divide-white/5">
                    {playlists.map((pl) => {
                        const isSelected = selected?.id === pl.id;
                        return (
                            <button
                                key={pl.id}
                                type="button"
                                onClick={() => setSelectedId(pl.id)}
                                className={`w-full flex items-center gap-3 px-3.5 py-3 text-left transition-colors cursor-pointer ${
                                    isSelected ? "bg-emerald-500/15" : "hover:bg-white/5"
                                }`}
                            >
                                <div className="w-10 h-10 shrink-0 rounded-lg bg-neutral-800 flex items-center justify-center text-emerald-400">
                                    <ListMusic className="w-5 h-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className={`text-sm font-medium truncate ${isSelected ? "text-emerald-300" : "text-white"}`}>
                                        {pl.title}
                                    </p>
                                    <p className="text-xs text-neutral-400 truncate">
                                        {pl.description ?? "Official Matify Playlist"}
                                    </p>
                                </div>
                            </button>
                        );
                    })}
                    {playlists.length === 0 && (
                        <div className="p-6 text-center text-xs text-neutral-500">
                            No official playlists yet
                        </div>
                    )}
                </div>
            </div>

            {selected ? (
                <div className="flex flex-col gap-6 rounded-2xl border border-white/10 bg-neutral-900/50 p-6 overflow-y-auto">
                    <div className="flex items-start justify-between">
                        <div>
                            <span className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
                                Official Playlist
                            </span>
                            <h2 className="text-2xl font-bold text-white mt-1">{selected.title}</h2>
                            {selected.description && (
                                <p className="text-sm text-neutral-400 mt-1">{selected.description}</p>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={() => handleDelete(selected.id)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-medium cursor-pointer"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                        </button>
                    </div>

                    <div className="flex flex-col gap-2">
                        <input
                            type="text"
                            value={trackQuery}
                            onChange={(e) => setTrackQuery(e.target.value)}
                            placeholder="Search catalog to add tracks..."
                            className="px-3.5 py-2 rounded-xl bg-neutral-950 border border-white/10 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-emerald-400"
                        />
                        {matchingTracks.length > 0 && (
                            <div className="rounded-xl border border-white/10 bg-neutral-950 divide-y divide-white/5">
                                {matchingTracks.map((t) => (
                                    <div key={t.id} className="flex items-center justify-between px-3.5 py-2 text-sm">
                                        <span className="truncate text-neutral-200">
                                            {t.title} <span className="text-neutral-500">— {t.artist}</span>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => handleAddTrack(t.id)}
                                            className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 text-xs font-medium cursor-pointer"
                                        >
                                            Add
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="divide-y divide-white/5 rounded-xl border border-white/10 bg-neutral-950/60">
                        {entries.map((entry, idx) => (
                            <div key={entry.entryId} className="flex items-center justify-between px-4 py-2.5 text-sm">
                                <span className="text-white truncate">
                                    <span className="text-neutral-500 mr-3 tabular-nums">{idx + 1}</span>
                                    {entry.track.title}
                                    <span className="text-neutral-400 ml-2">— {entry.track.artist}</span>
                                </span>
                                <button
                                    type="button"
                                    onClick={() => handleRemoveEntry(entry.entryId)}
                                    className="p-1 text-neutral-400 hover:text-red-400 cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        ))}
                        {entries.length === 0 && (
                            <div className="p-6 text-center text-xs text-neutral-500">
                                No tracks in this playlist yet
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div className="flex items-center justify-center rounded-2xl border border-white/10 bg-neutral-900/50 text-sm text-neutral-500">
                    Create or select an official playlist
                </div>
            )}
        </div>
    );
}
