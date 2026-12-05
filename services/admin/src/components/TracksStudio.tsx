import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Track } from "@matify/types";
import { Check, Film, ImagePlus, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { deleteTrack, updateLyrics, updateTrack, uploadMotionCover, uploadTrackCover } from "../api/admin.ts";
import { ConfirmDialog } from "./ConfirmDialog.tsx";
import LyricsComposer from "./LyricsComposer.tsx";

interface TracksStudioProps {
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

export function TracksStudio({ tracks, onRefresh }: TracksStudioProps) {
    const [query, setQuery] = useState("");
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [form, setForm] = useState({
        title: "",
        artist: "",
        album: "",
        trackNumber: "",
        syncedLyrics: "",
    });
    const [saving, setSaving] = useState(false);
    const [uploadingAsset, setUploadingAsset] = useState<"cover" | "motion" | null>(null);
    const [statusMsg, setStatusMsg] = useState<string | null>(null);
    const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
    const [isComposerOpen, setIsComposerOpen] = useState(false);

    const coverInputRef = useRef<HTMLInputElement>(null);
    const motionInputRef = useRef<HTMLInputElement>(null);

    const formId = useId();
    const searchId = useId();
    const titleId = useId();
    const artistId = useId();
    const albumId = useId();
    const trackNoId = useId();
    const lyricsId = useId();

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return tracks;
        return tracks.filter(
            (t) =>
                t.title.toLowerCase().includes(q) ||
                (t.artist ?? "").toLowerCase().includes(q) ||
                (t.album ?? "").toLowerCase().includes(q)
        );
    }, [tracks, query]);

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
        setStatusMsg(null);
    }, [
        selected?.id,
        selected?.title,
        selected?.artist,
        selected?.album,
        selected?.trackNumber,
        selected?.syncedLyrics,
    ]);

    const isDirty = useMemo(() => {
        if (!selected) return false;
        const origNo = selected.trackNumber != null ? String(selected.trackNumber) : "";
        return (
            form.title !== selected.title ||
            form.artist !== (selected.artist ?? "") ||
            form.album !== (selected.album ?? "") ||
            form.trackNumber !== origNo ||
            form.syncedLyrics !== (selected.syncedLyrics ?? "")
        );
    }, [form, selected]);

    const showFeedback = (msg: string) => {
        setStatusMsg(msg);
        window.setTimeout(() => {
            setStatusMsg((cur) => (cur === msg ? null : cur));
        }, 2500);
    };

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
            showFeedback("Changes saved");
        } finally {
            setSaving(false);
        }
    };

    const handleCoverChange = async (file?: File) => {
        if (!file || !selected) return;
        setUploadingAsset("cover");
        try {
            await uploadTrackCover(selected.id, file);
            onRefresh();
            showFeedback("Cover updated");
        } finally {
            setUploadingAsset(null);
            if (coverInputRef.current) coverInputRef.current.value = "";
        }
    };

    const handleMotionChange = async (file?: File) => {
        if (!file || !selected) return;
        setUploadingAsset("motion");
        try {
            await uploadMotionCover(selected.id, file);
            showFeedback("Motion queued");
            window.setTimeout(onRefresh, 2000);
        } finally {
            setUploadingAsset(null);
            if (motionInputRef.current) motionInputRef.current.value = "";
        }
    };

    const executeDelete = async () => {
        if (!selected) return;
        await deleteTrack(selected.id);
        setSelectedId(null);
        onRefresh();
    };

    return (
        <div className="grid grid-cols-[360px_1fr] h-full overflow-hidden">
            <div className="flex flex-col h-full border-r border-zinc-800/80 bg-[#09090b] overflow-hidden">
                <search className="h-12 shrink-0 px-3 border-b border-zinc-800/80 flex items-center justify-between gap-2">
                    <div className="relative flex-1 flex items-center">
                        <label htmlFor={searchId} className="visually-hidden">
                            Filter tracks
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
                            placeholder="Filter tracks..."
                            className="h-8 w-full rounded-md border border-zinc-800 bg-[#0c0c0e] pl-8 pr-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600"
                        />
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
                        {filtered.length}/{tracks.length}
                    </span>
                </search>

                <div className="studio-scroll flex-1 overflow-y-auto divide-y divide-zinc-800/50">
                    {filtered.map((track) => {
                        const isSelected = selected?.id === track.id;
                        return (
                            <button
                                key={track.id}
                                type="button"
                                onClick={() => setSelectedId(track.id)}
                                className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors cursor-pointer ${
                                    isSelected
                                        ? "bg-zinc-800/75 text-zinc-100"
                                        : "hover:bg-zinc-900/70 text-zinc-300"
                                }`}
                            >
                                {track.coverUrl ? (
                                    <img
                                        src={track.coverUrl}
                                        alt=""
                                        className="h-8 w-8 shrink-0 rounded object-cover bg-zinc-900 border border-zinc-800"
                                    />
                                ) : (
                                    <div className="h-8 w-8 shrink-0 rounded bg-zinc-900 border border-zinc-800" />
                                )}
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="truncate text-xs font-medium text-zinc-100">
                                            {track.title}
                                        </p>
                                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-500">
                                            {formatDuration(track.durationMs)}
                                        </span>
                                    </div>
                                    <div className="mt-0.5 flex items-center justify-between gap-2">
                                        <p className="truncate text-[11px] text-zinc-500">
                                            {track.artist ?? "Unknown Artist"}
                                        </p>
                                        <div className="flex items-center gap-1 shrink-0">
                                            {track.syncedLyrics && (
                                                <span className="rounded bg-zinc-800 px-1 py-px font-mono text-[9px] text-zinc-400">
                                                    LRC
                                                </span>
                                            )}
                                            {track.motion_cover_url && (
                                                <span className="rounded bg-zinc-800 px-1 py-px font-mono text-[9px] text-zinc-400">
                                                    MP4
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                    {filtered.length === 0 && (
                        <div className="p-6 text-center text-xs text-zinc-500">
                            No matching tracks
                        </div>
                    )}
                </div>
            </div>

            {selected ? (
                <div className="flex flex-col h-full overflow-hidden bg-[#09090b]">
                    <header className="h-12 shrink-0 px-6 border-b border-zinc-800/80 flex items-center justify-between gap-4 bg-[#09090b]">
                        <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs text-zinc-500">Tracks</span>
                            <span className="text-xs text-zinc-700">/</span>
                            <h1 className="truncate text-xs font-semibold text-zinc-100">
                                {selected.title}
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

                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => setConfirmDeleteOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-red-400 hover:border-red-900/60 hover:bg-red-950/30 transition-colors cursor-pointer"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                            </button>
                            <button
                                type="submit"
                                form={formId}
                                disabled={saving}
                                className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-50 transition-colors cursor-pointer"
                            >
                                {saving ? "Saving..." : "Save changes"}
                            </button>
                        </div>
                    </header>

                    <form
                        id={formId}
                        onSubmit={handleSave}
                        className="studio-scroll flex-1 overflow-y-auto p-6"
                    >
                        <div className="max-w-3xl space-y-6">
                            <section className="flex items-start gap-5 pb-6 border-b border-zinc-800/80">
                                <div className="relative h-24 w-24 shrink-0 rounded-md overflow-hidden bg-zinc-900 border border-zinc-800">
                                    {selected.coverUrl && (
                                        <img
                                            src={selected.coverUrl}
                                            alt={selected.title}
                                            className="h-full w-full object-cover"
                                        />
                                    )}
                                    {selected.motion_cover_url && (
                                        <video
                                            src={selected.motion_cover_url}
                                            autoPlay
                                            loop
                                            muted
                                            playsInline
                                            className="absolute inset-0 h-full w-full object-cover"
                                        />
                                    )}
                                </div>

                                <div className="flex-1 min-w-0 space-y-3">
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-md border border-zinc-800/80 bg-[#0c0c0e] px-3 py-2">
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                                                Track ID
                                            </div>
                                            <div
                                                title={selected.id}
                                                className="mt-0.5 truncate font-mono text-xs text-zinc-300"
                                            >
                                                {selected.id.slice(0, 8)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                                                Duration
                                            </div>
                                            <div className="mt-0.5 font-mono text-xs tabular-nums text-zinc-300">
                                                {formatDuration(selected.durationMs)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                                                Plays
                                            </div>
                                            <div className="mt-0.5 font-mono text-xs tabular-nums text-zinc-300">
                                                {selected.playCount ?? 0}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                                                Motion Art
                                            </div>
                                            <div className="mt-0.5 font-mono text-xs text-zinc-300">
                                                {selected.motion_cover_url ? "Attached" : "None"}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            disabled={uploadingAsset !== null}
                                            onClick={() => coverInputRef.current?.click()}
                                            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
                                        >
                                            <ImagePlus className="h-3.5 w-3.5 text-zinc-400" />
                                            {uploadingAsset === "cover" ? "Uploading..." : "Replace cover"}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={uploadingAsset !== null}
                                            onClick={() => motionInputRef.current?.click()}
                                            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
                                        >
                                            <Film className="h-3.5 w-3.5 text-zinc-400" />
                                            {uploadingAsset === "motion"
                                                ? "Uploading..."
                                                : selected.motion_cover_url
                                                  ? "Replace motion MP4"
                                                  : "Attach motion MP4"}
                                        </button>

                                        <input
                                            ref={coverInputRef}
                                            type="file"
                                            accept="image/*"
                                            tabIndex={-1}
                                            onChange={(e) => handleCoverChange(e.target.files?.[0])}
                                            className="visually-hidden"
                                        />
                                        <input
                                            ref={motionInputRef}
                                            type="file"
                                            accept="video/mp4,video/webm"
                                            tabIndex={-1}
                                            onChange={(e) => handleMotionChange(e.target.files?.[0])}
                                            className="visually-hidden"
                                        />
                                    </div>
                                </div>
                            </section>

                            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor={titleId} className="text-xs font-medium text-zinc-300">
                                        Title
                                    </label>
                                    <input
                                        id={titleId}
                                        name="title"
                                        type="text"
                                        required
                                        value={form.title}
                                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                                        className="h-9 rounded-md border border-zinc-800 bg-[#0c0c0e] px-3 text-xs text-zinc-100 focus:border-zinc-500"
                                    />
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor={artistId} className="text-xs font-medium text-zinc-300">
                                        Artists <span className="font-normal text-zinc-500">(comma-separated)</span>
                                    </label>
                                    <input
                                        id={artistId}
                                        name="artist"
                                        type="text"
                                        value={form.artist}
                                        onChange={(e) => setForm({ ...form, artist: e.target.value })}
                                        className="h-9 rounded-md border border-zinc-800 bg-[#0c0c0e] px-3 text-xs text-zinc-100 focus:border-zinc-500"
                                    />
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor={albumId} className="text-xs font-medium text-zinc-300">
                                        Album
                                    </label>
                                    <input
                                        id={albumId}
                                        name="album"
                                        type="text"
                                        value={form.album}
                                        onChange={(e) => setForm({ ...form, album: e.target.value })}
                                        className="h-9 rounded-md border border-zinc-800 bg-[#0c0c0e] px-3 text-xs text-zinc-100 focus:border-zinc-500"
                                    />
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor={trackNoId} className="text-xs font-medium text-zinc-300">
                                        Track number
                                    </label>
                                    <input
                                        id={trackNoId}
                                        name="trackNumber"
                                        type="text"
                                        inputMode="numeric"
                                        pattern="[0-9]*"
                                        value={form.trackNumber}
                                        onChange={(e) => setForm({ ...form, trackNumber: e.target.value })}
                                        className="h-9 rounded-md border border-zinc-800 bg-[#0c0c0e] px-3 font-mono text-xs tabular-nums text-zinc-100 focus:border-zinc-500"
                                    />
                                </div>
                            </section>

                            <section className="flex flex-col gap-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <label htmlFor={lyricsId} className="text-xs font-medium text-zinc-300">
                                        Synced lyrics (LRC)
                                    </label>
                                    <div className="flex items-center gap-3">
                                        <span className="font-mono text-[10px] text-zinc-500">
                                            [mm:ss.xx] timestamp format
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setIsComposerOpen(true)}
                                            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                                        >
                                            <SlidersHorizontal className="h-3.5 w-3.5" />
                                            Open Composer
                                        </button>
                                    </div>
                                </div>
                                <textarea
                                    id={lyricsId}
                                    name="syncedLyrics"
                                    rows={12}
                                    value={form.syncedLyrics}
                                    onChange={(e) => setForm({ ...form, syncedLyrics: e.target.value })}
                                    placeholder="[00:12.34] First lyric line..."
                                    className="min-h-[200px] resize-y rounded-md border border-zinc-800 bg-[#0c0c0e] p-3 font-mono text-xs leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-500"
                                />
                            </section>
                        </div>
                    </form>

                    <ConfirmDialog
                        open={confirmDeleteOpen}
                        title="Delete track permanently?"
                        description={`This will remove "${selected.title}" and its streamed assets from the catalog. This action cannot be undone.`}
                        confirmLabel="Delete track"
                        onConfirm={executeDelete}
                        onClose={() => setConfirmDeleteOpen(false)}
                    />

                    {isComposerOpen && (
                        <LyricsComposer
                            track={selected}
                            initialLrc={form.syncedLyrics}
                            onApply={(newLrc) => {
                                setForm((prev) => ({ ...prev, syncedLyrics: newLrc }));
                                setIsComposerOpen(false);
                            }}
                            onClose={() => setIsComposerOpen(false)}
                        />
                    )}
                </div>
            ) : (
                <div className="flex items-center justify-center h-full text-xs text-zinc-500">
                    Select a track from the catalog
                </div>
            )}
        </div>
    );
}
