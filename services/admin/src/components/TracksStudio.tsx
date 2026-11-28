import React, { useEffect, useRef, useState } from "react";
import type { Track } from "@matify/types";
import { Film, ImagePlus, Save, Search, Trash2 } from "lucide-react";
import { deleteTrack, updateLyrics, updateTrack, uploadMotionCover, uploadTrackCover } from "../api/admin.ts";

interface TracksStudioProps {
    tracks: Track[];
    onRefresh: () => void;
}

export function TracksStudio({ tracks, onRefresh }: TracksStudioProps) {
    const [query, setQuery] = useState("");
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [form, setForm] = useState({ title: "", artist: "", album: "", trackNumber: "", syncedLyrics: "" });
    const [saving, setSaving] = useState(false);

    const coverInputRef = useRef<HTMLInputElement>(null);
    const motionInputRef = useRef<HTMLInputElement>(null);

    const filtered = tracks.filter((t) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        return (
            t.title.toLowerCase().includes(q) ||
            (t.artist ?? "").toLowerCase().includes(q) ||
            (t.album ?? "").toLowerCase().includes(q)
        );
    });

    const selected = tracks.find((t) => t.id === selectedId) ?? filtered[0] ?? null;

    useEffect(() => {
        if (!selected) return;
        setForm({
            title: selected.title,
            artist: selected.artist ?? "",
            album: selected.album ?? "",
            trackNumber: selected.trackNumber != null ? String(selected.trackNumber) : "",
            syncedLyrics: selected.syncedLyrics ?? "",
        });
    }, [selected?.id, selected?.title, selected?.artist, selected?.album, selected?.trackNumber, selected?.syncedLyrics]);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selected) return;
        setSaving(true);
        try {
            await updateTrack(selected.id, {
                title: form.title.trim() || undefined,
                artist: form.artist.trim() || null,
                album: form.album.trim() || null,
                trackNumber: form.trackNumber.trim() ? Number(form.trackNumber) : null,
            });
            if (form.syncedLyrics !== (selected.syncedLyrics ?? "")) {
                await updateLyrics(selected.id, form.syncedLyrics);
            }
            onRefresh();
        } finally {
            setSaving(false);
        }
    };

    const handleCoverChange = async (file?: File) => {
        if (!file || !selected) return;
        await uploadTrackCover(selected.id, file);
        onRefresh();
    };

    const handleMotionChange = async (file?: File) => {
        if (!file || !selected) return;
        await uploadMotionCover(selected.id, file);
        setTimeout(onRefresh, 2000);
    };

    const handleDelete = async () => {
        if (!selected || !window.confirm(`Delete "${selected.title}"?`)) return;
        await deleteTrack(selected.id);
        setSelectedId(null);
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
                            placeholder="Search tracks..."
                            className="w-full pl-9 pr-3 py-2 rounded-xl bg-neutral-950 border border-white/10 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-emerald-400"
                        />
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-white/5">
                    {filtered.map((track) => {
                        const isSelected = selected?.id === track.id;
                        return (
                            <button
                                key={track.id}
                                type="button"
                                onClick={() => setSelectedId(track.id)}
                                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                                    isSelected ? "bg-emerald-500/15" : "hover:bg-white/5"
                                }`}
                            >
                                {track.coverUrl ? (
                                    <img
                                        src={track.coverUrl}
                                        alt={track.title}
                                        className="w-10 h-10 shrink-0 rounded object-cover bg-neutral-800"
                                    />
                                ) : (
                                    <div className="w-10 h-10 shrink-0 rounded bg-neutral-800" />
                                )}
                                <div className="min-w-0 flex-1">
                                    <p className={`text-sm font-medium truncate ${isSelected ? "text-emerald-300" : "text-white"}`}>
                                        {track.title}
                                    </p>
                                    <p className="text-xs text-neutral-400 truncate">
                                        {track.artist ?? "Unknown"}
                                    </p>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>

            {selected ? (
                <form
                    onSubmit={handleSave}
                    className="flex flex-col gap-6 rounded-2xl border border-white/10 bg-neutral-900/50 p-6 overflow-y-auto"
                >
                    <div className="flex items-start justify-between gap-6">
                        <div className="flex items-center gap-5">
                            <div className="relative w-32 h-32 shrink-0 rounded-xl overflow-hidden bg-neutral-800 border border-white/10">
                                {selected.coverUrl && (
                                    <img src={selected.coverUrl} alt={selected.title} className="w-full h-full object-cover" />
                                )}
                            </div>
                            <div className="flex flex-col gap-2.5">
                                <h2 className="text-xl font-bold text-white">{selected.title}</h2>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        onClick={() => coverInputRef.current?.click()}
                                        className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-white cursor-pointer"
                                    >
                                        <ImagePlus className="w-3.5 h-3.5" />
                                        Change Cover
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => motionInputRef.current?.click()}
                                        className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                                            selected.motion_cover_url
                                                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                                                : "bg-neutral-800 hover:bg-neutral-700 text-white"
                                        }`}
                                    >
                                        <Film className="w-3.5 h-3.5" />
                                        {selected.motion_cover_url ? "Replace Motion" : "Add Motion"}
                                    </button>
                                </div>
                                <input
                                    ref={coverInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => handleCoverChange(e.target.files?.[0])}
                                    className="hidden"
                                />
                                <input
                                    ref={motionInputRef}
                                    type="file"
                                    accept="video/mp4,video/webm"
                                    onChange={(e) => handleMotionChange(e.target.files?.[0])}
                                    className="hidden"
                                />
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleDelete}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-medium cursor-pointer"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                        </button>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <label className="flex flex-col gap-1.5 text-xs">
                            <span className="text-neutral-400 font-medium">Title</span>
                            <input
                                type="text"
                                value={form.title}
                                onChange={(e) => setForm({ ...form, title: e.target.value })}
                                className="px-3 py-2 rounded-lg bg-neutral-950 border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-400"
                            />
                        </label>
                        <label className="flex flex-col gap-1.5 text-xs">
                            <span className="text-neutral-400 font-medium">Artist</span>
                            <input
                                type="text"
                                value={form.artist}
                                onChange={(e) => setForm({ ...form, artist: e.target.value })}
                                className="px-3 py-2 rounded-lg bg-neutral-950 border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-400"
                            />
                        </label>
                        <label className="flex flex-col gap-1.5 text-xs">
                            <span className="text-neutral-400 font-medium">Album</span>
                            <input
                                type="text"
                                value={form.album}
                                onChange={(e) => setForm({ ...form, album: e.target.value })}
                                className="px-3 py-2 rounded-lg bg-neutral-950 border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-400"
                            />
                        </label>
                        <label className="flex flex-col gap-1.5 text-xs">
                            <span className="text-neutral-400 font-medium">Track Number</span>
                            <input
                                type="number"
                                value={form.trackNumber}
                                onChange={(e) => setForm({ ...form, trackNumber: e.target.value })}
                                className="px-3 py-2 rounded-lg bg-neutral-950 border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-400"
                            />
                        </label>
                    </div>

                    <label className="flex flex-col gap-1.5 text-xs flex-1">
                        <span className="text-neutral-400 font-medium">Synced Lyrics (LRC)</span>
                        <textarea
                            value={form.syncedLyrics}
                            onChange={(e) => setForm({ ...form, syncedLyrics: e.target.value })}
                            placeholder="[00:12.34] Line..."
                            className="flex-1 min-h-[160px] p-3 rounded-xl bg-neutral-950 border border-white/10 text-xs font-mono text-neutral-200 focus:outline-none focus:border-emerald-400 resize-none"
                        />
                    </label>

                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={saving}
                            className="flex items-center gap-2 px-5 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black text-sm font-semibold cursor-pointer"
                        >
                            <Save className="w-4 h-4" />
                            {saving ? "Saving..." : "Save Changes"}
                        </button>
                    </div>
                </form>
            ) : (
                <div className="flex items-center justify-center rounded-2xl border border-white/10 bg-neutral-900/50 text-sm text-neutral-500">
                    Select a track to edit
                </div>
            )}
        </div>
    );
}
