import React, { useRef, useState } from "react";
import { CheckCircle2, Loader2, UploadCloud, XCircle } from "lucide-react";
import { uploadTrack } from "../api/admin.ts";

interface UploadItem {
    id: string;
    name: string;
    progress: number;
    status: "uploading" | "queued" | "error";
}

export function TrackUploadPanel({ onUploaded }: { onUploaded: () => void }) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [dragging, setDragging] = useState(false);
    const [items, setItems] = useState<UploadItem[]>([]);

    const handleFiles = async (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        const files = Array.from(fileList);

        for (const file of files) {
            const id = `${file.name}-${Date.now()}-${Math.random()}`;
            setItems((prev) => [{ id, name: file.name, progress: 0, status: "uploading" }, ...prev]);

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
                setTimeout(onUploaded, 2500);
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
        <section className="flex flex-col gap-4">
            <div
                onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                onClick={() => inputRef.current?.click()}
                className={`flex flex-col items-center justify-center gap-3 p-8 rounded-2xl border-2 border-dashed transition-colors cursor-pointer ${
                    dragging
                        ? "border-emerald-400 bg-emerald-500/10"
                        : "border-white/15 bg-neutral-900/60 hover:border-white/30"
                }`}
            >
                <UploadCloud className="w-10 h-10 text-emerald-400" />
                <div className="text-center">
                    <p className="text-sm font-semibold text-white">
                        Drop audio files here or click to browse
                    </p>
                    <p className="text-xs text-neutral-400 mt-1">
                        MP3 / FLAC / WAV — automatically transcoded to HLS by worker
                    </p>
                </div>
                <input
                    ref={inputRef}
                    type="file"
                    accept="audio/*"
                    multiple
                    onChange={(e) => handleFiles(e.target.files)}
                    className="hidden"
                />
            </div>

            {items.length > 0 && (
                <div className="flex flex-col gap-2">
                    {items.slice(0, 6).map((item) => (
                        <div
                            key={item.id}
                            className="flex items-center justify-between gap-4 px-4 py-2.5 rounded-xl bg-neutral-900 border border-white/10 text-sm"
                        >
                            <span className="truncate text-neutral-200 flex-1">{item.name}</span>
                            <div className="w-36 h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                                <div
                                    style={{ width: `${item.progress}%` }}
                                    className={`h-full transition-all ${
                                        item.status === "error" ? "bg-red-500" : "bg-emerald-400"
                                    }`}
                                />
                            </div>
                            <span className="w-24 flex items-center justify-end gap-1.5 text-xs">
                                {item.status === "uploading" && (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                                        <span className="text-neutral-300">{item.progress}%</span>
                                    </>
                                )}
                                {item.status === "queued" && (
                                    <>
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                        <span className="text-emerald-400">Queued</span>
                                    </>
                                )}
                                {item.status === "error" && (
                                    <>
                                        <XCircle className="w-3.5 h-3.5 text-red-400" />
                                        <span className="text-red-400">Failed</span>
                                    </>
                                )}
                            </span>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}
