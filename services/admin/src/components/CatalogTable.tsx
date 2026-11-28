import { useRef, useState } from "react";
import type { Track } from "@matify/types";
import { Check, Film, Pencil, Search, Trash2, X } from "lucide-react";
import { deleteTrack, updateTrack, uploadMotionCover } from "../api/admin.ts";

interface CatalogTableProps {
    tracks: Track[];
    onRefresh: () => void;
}

export function CatalogTable({ tracks, onRefresh }: CatalogTableProps) {
    const [query, setQuery] = useState("");
    const [editingId, setEditingId] = useState<string | null>(null);
    const [draft, setDraft] = useState({ title: "", artist: "", album: "", trackNumber: "" });
    const motionInputRef = useRef<HTMLInputElement>(null);
    const motionTargetIdRef = useRef<string | null>(null);

    const filtered = tracks.filter((t) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        return (
            t.title.toLowerCase().includes(q) ||
            (t.artist ?? "").toLowerCase().includes(q) ||
            (t.album ?? "").toLowerCase().includes(q)
        );
    });

    const startEdit = (track: Track) => {
        setEditingId(track.id);
        setDraft({
            title: track.title,
            artist: track.artist ?? "",
            album: track.album ?? "",
            trackNumber: track.trackNumber != null ? String(track.trackNumber) : "",
        });
    };

    const saveEdit = async (id: string) => {
        await updateTrack(id, {
            title: draft.title.trim() || undefined,
            artist: draft.artist.trim() || null,
            album: draft.album.trim() || null,
            trackNumber: draft.trackNumber.trim() ? Number(draft.trackNumber) : null,
        });
        setEditingId(null);
        onRefresh();
    };

    const handleDelete = async (track: Track) => {
        if (!window.confirm(`Delete "${track.title}"?`)) return;
        await deleteTrack(track.id);
        onRefresh();
    };

    const triggerMotionUpload = (trackId: string) => {
        motionTargetIdRef.current = trackId;
        motionInputRef.current?.click();
    };

    const handleMotionFile = async (file?: File) => {
        const trackId = motionTargetIdRef.current;
        if (!file || !trackId) return;
        await uploadMotionCover(trackId, file);
        motionTargetIdRef.current = null;
        setTimeout(onRefresh, 2000);
    };

    return (
        <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Filter catalog by title, artist, album..."
                        className="w-full pl-10 pr-4 py-2 rounded-xl bg-neutral-900 border border-white/10 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-emerald-400"
                    />
                </div>
                <span className="text-xs text-neutral-400">
                    {filtered.length} / {tracks.length} tracks
                </span>
            </div>

            <input
                ref={motionInputRef}
                type="file"
                accept="video/mp4,video/webm"
                onChange={(e) => handleMotionFile(e.target.files?.[0])}
                className="hidden"
            />

            <div className="rounded-2xl border border-white/10 bg-neutral-900/50 overflow-hidden">
                <div className="grid grid-cols-[3rem_3.5rem_2fr_1.5fr_1.5fr_6rem_7rem] items-center gap-3 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-400 border-b border-white/10 bg-neutral-900">
                    <span>#</span>
                    <span>Cover</span>
                    <span>Title</span>
                    <span>Artist</span>
                    <span>Album</span>
                    <span>Motion</span>
                    <span className="text-right">Actions</span>
                </div>

                <div className="divide-y divide-white/5">
                    {filtered.map((track) => {
                        const isEditing = editingId === track.id;
                        return (
                            <div
                                key={track.id}
                                className="grid grid-cols-[3rem_3.5rem_2fr_1.5fr_1.5fr_6rem_7rem] items-center gap-3 px-4 py-2.5 text-sm hover:bg-white/5 transition-colors"
                            >
                                {isEditing ? (
                                    <input
                                        type="number"
                                        value={draft.trackNumber}
                                        onChange={(e) => setDraft({ ...draft, trackNumber: e.target.value })}
                                        className="w-11 px-1.5 py-1 rounded bg-neutral-950 border border-white/20 text-xs text-white"
                                    />
                                ) : (
                                    <span className="text-xs tabular-nums text-neutral-500">
                                        {track.trackNumber ?? "—"}
                                    </span>
                                )}

                                {track.coverUrl ? (
                                    <img
                                        src={track.coverUrl}
                                        alt={track.title}
                                        className="w-10 h-10 rounded object-cover bg-neutral-800"
                                    />
                                ) : (
                                    <div className="w-10 h-10 rounded bg-neutral-800" />
                                )}

                                {isEditing ? (
                                    <input
                                        type="text"
                                        value={draft.title}
                                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                                        className="px-2 py-1 rounded bg-neutral-950 border border-white/20 text-sm text-white"
                                    />
                                ) : (
                                    <span className="truncate font-medium text-white">{track.title}</span>
                                )}

                                {isEditing ? (
                                    <input
                                        type="text"
                                        value={draft.artist}
                                        onChange={(e) => setDraft({ ...draft, artist: e.target.value })}
                                        className="px-2 py-1 rounded bg-neutral-950 border border-white/20 text-sm text-white"
                                    />
                                ) : (
                                    <span className="truncate text-neutral-300">{track.artist ?? "—"}</span>
                                )}

                                {isEditing ? (
                                    <input
                                        type="text"
                                        value={draft.album}
                                        onChange={(e) => setDraft({ ...draft, album: e.target.value })}
                                        className="px-2 py-1 rounded bg-neutral-950 border border-white/20 text-sm text-white"
                                    />
                                ) : (
                                    <span className="truncate text-neutral-400">{track.album ?? "—"}</span>
                                )}

                                <button
                                    type="button"
                                    onClick={() => triggerMotionUpload(track.id)}
                                    title="Upload motion cover"
                                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium w-fit cursor-pointer transition-colors ${
                                        track.motion_cover_url
                                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30"
                                            : "bg-neutral-800 text-neutral-400 hover:text-white"
                                    }`}
                                >
                                    <Film className="w-3.5 h-3.5" />
                                    {track.motion_cover_url ? "Active" : "Add"}
                                </button>

                                <div className="flex items-center justify-end gap-1.5">
                                    {isEditing ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => saveEdit(track.id)}
                                                className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 cursor-pointer"
                                            >
                                                <Check className="w-4 h-4" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditingId(null)}
                                                className="p-1.5 rounded-lg bg-neutral-800 text-neutral-400 hover:text-white cursor-pointer"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => startEdit(track)}
                                                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 cursor-pointer"
                                            >
                                                <Pencil className="w-4 h-4" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(track)}
                                                className="p-1.5 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
