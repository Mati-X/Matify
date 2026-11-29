import React, { useId, useRef, useState } from "react";
import { CheckCircle2, Loader2, Upload, XCircle } from "lucide-react";
import { uploadTrack } from "../api/admin.ts";

interface UploadItem {
    id: string;
    name: string;
    sizeBytes: number;
    progress: number;
    status: "uploading" | "queued" | "error";
}

function formatBytes(bytes: number): string {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function TrackUploadPanel({ onUploaded }: { onUploaded: () => void }) {
    const inputRef = useRef<HTMLInputElement>(null);
    const inputId = useId();
    const [dragging, setDragging] = useState(false);
    const [items, setItems] = useState<UploadItem[]>([]);

    const handleFiles = async (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        const files = Array.from(fileList);

        for (const file of files) {
            const id = `${file.name}-${Date.now()}-${Math.random()}`;
            setItems((prev) => [
                { id, name: file.name, sizeBytes: file.size, progress: 0, status: "uploading" },
                ...prev,
            ]);

            try {
                await uploadTrack(file, (percent) => {
                    setItems((prev) =>
                        prev.map((item) => (item.id === id ? { ...item, progress: percent } : item))
                    );
                });
                setItems((prev) =>
                    prev.map((item) =>
                        item.id === id ? { ...item, progress: 100, status: "queued" } : item
                    )
                );
                window.setTimeout(onUploaded, 2500);
            } catch {
                setItems((prev) =>
                    prev.map((item) => (item.id === id ? { ...item, status: "error" } : item))
                );
            }
        }
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
    };

    return (
        <div className="flex flex-col h-full overflow-hidden bg-[#09090b]">
            <header className="h-12 shrink-0 px-6 border-b border-zinc-800/80 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <span className="text-xs text-zinc-500">Ingestion</span>
                    <span className="text-xs text-zinc-700">/</span>
                    <h1 className="text-xs font-semibold text-zinc-100">Upload Audio</h1>
                </div>
                {items.length > 0 && (
                    <button
                        type="button"
                        onClick={() => setItems([])}
                        className="text-xs text-zinc-500 hover:text-zinc-300 cursor-pointer"
                    >
                        Clear log
                    </button>
                )}
            </header>

            <div className="studio-scroll flex-1 overflow-y-auto p-6">
                <div className="max-w-3xl space-y-6">
                    <div
                        onDragOver={(e) => {
                            e.preventDefault();
                            setDragging(true);
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={handleDrop}
                        className={`flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-6 py-10 transition-colors ${
                            dragging
                                ? "border-zinc-400 bg-zinc-900/70"
                                : "border-zinc-800 bg-[#0c0c0e] hover:border-zinc-700"
                        }`}
                    >
                        <div className="rounded-md border border-zinc-800 bg-zinc-900 p-2.5 text-zinc-300">
                            <Upload className="h-5 w-5" />
                        </div>
                        <div className="text-center space-y-1">
                            <p className="text-xs font-medium text-zinc-200">
                                Drop audio files here or select from disk
                            </p>
                            <p className="text-[11px] text-zinc-500">
                                Supports MP3, FLAC, WAV · ID3v2.4 metadata, cover art &amp; LRCLIB lyrics extracted by worker
                            </p>
                        </div>
                        <label
                            htmlFor={inputId}
                            className="mt-1 inline-flex items-center rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
                        >
                            Choose audio files
                        </label>
                        <input
                            ref={inputRef}
                            id={inputId}
                            type="file"
                            accept="audio/*"
                            multiple
                            onChange={(e) => {
                                handleFiles(e.target.files);
                                e.target.value = "";
                            }}
                            className="visually-hidden"
                        />
                    </div>

                    {items.length > 0 && (
                        <section className="space-y-2">
                            <h2 className="text-xs font-medium text-zinc-400">Ingestion queue</h2>
                            <div className="rounded-md border border-zinc-800/80 bg-[#0c0c0e] overflow-hidden">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-zinc-800/80 text-[11px] font-medium text-zinc-500">
                                            <th className="py-2 pl-3 pr-2">Filename</th>
                                            <th className="w-20 py-2 px-2 font-mono">Size</th>
                                            <th className="w-36 py-2 px-2">Progress</th>
                                            <th className="w-28 py-2 pl-2 pr-3 text-right">State</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-800/50 text-xs">
                                        {items.map((item) => (
                                            <tr key={item.id}>
                                                <td className="py-2 pl-3 pr-2 font-medium text-zinc-200 truncate max-w-[280px]">
                                                    {item.name}
                                                </td>
                                                <td className="py-2 px-2 font-mono text-[11px] tabular-nums text-zinc-500">
                                                    {formatBytes(item.sizeBytes)}
                                                </td>
                                                <td className="py-2 px-2">
                                                    <div className="h-1.5 w-full rounded-sm bg-zinc-800 overflow-hidden">
                                                        <div
                                                            style={{ width: `${item.progress}%` }}
                                                            className={`h-full transition-all ${
                                                                item.status === "error"
                                                                    ? "bg-red-500"
                                                                    : "bg-zinc-200"
                                                            }`}
                                                        />
                                                    </div>
                                                </td>
                                                <td className="py-2 pl-2 pr-3 text-right font-mono text-[11px]">
                                                    {item.status === "uploading" && (
                                                        <span className="inline-flex items-center gap-1 text-zinc-300">
                                                            <Loader2 className="h-3 w-3 animate-spin" />
                                                            {item.progress}%
                                                        </span>
                                                    )}
                                                    {item.status === "queued" && (
                                                        <span className="inline-flex items-center gap-1 text-zinc-300">
                                                            <CheckCircle2 className="h-3 w-3 text-zinc-400" />
                                                            Queued
                                                        </span>
                                                    )}
                                                    {item.status === "error" && (
                                                        <span className="inline-flex items-center gap-1 text-red-400">
                                                            <XCircle className="h-3 w-3" />
                                                            Failed
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    )}
                </div>
            </div>
        </div>
    );
}
