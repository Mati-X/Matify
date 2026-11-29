import { useEffect, useId, useRef } from "react";

interface ConfirmDialogProps {
    open: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    onConfirm: () => void;
    onClose: () => void;
}

export function ConfirmDialog({
    open,
    title,
    description,
    confirmLabel = "Delete",
    onConfirm,
    onClose,
}: ConfirmDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const descId = useId();

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        if (open && !dialog.open) {
            dialog.showModal();
        } else if (!open && dialog.open) {
            dialog.close();
        }
    }, [open]);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        const handleClose = () => {
            const action = dialog.returnValue;
            dialog.returnValue = "";
            onClose();
            if (action === "confirm") {
                onConfirm();
            }
        };

        dialog.addEventListener("close", handleClose);

        // Fallback for browsers without native dialog closedBy="any"
        let cleanupFallback: (() => void) | undefined;
        if (!("closedBy" in HTMLDialogElement.prototype)) {
            let pressedOutside = false;
            const isOutside = (e: PointerEvent) => {
                const r = dialog.getBoundingClientRect();
                return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
            };
            const onDown = (e: PointerEvent) => {
                pressedOutside = isOutside(e);
            };
            const onUp = (e: PointerEvent) => {
                if (pressedOutside && isOutside(e)) dialog.close();
            };
            dialog.addEventListener("pointerdown", onDown);
            dialog.addEventListener("pointerup", onUp);
            cleanupFallback = () => {
                dialog.removeEventListener("pointerdown", onDown);
                dialog.removeEventListener("pointerup", onUp);
            };
        }

        return () => {
            dialog.removeEventListener("close", handleClose);
            cleanupFallback?.();
        };
    }, [onConfirm, onClose]);

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            aria-describedby={descId}
            {...({ closedby: "any" } as Record<string, string>)}
            className="m-auto w-full max-w-md rounded-lg border border-zinc-800 bg-[#111113] p-0 text-zinc-100 shadow-2xl"
        >
            <div className="p-5">
                <h1 id={titleId} className="text-sm font-semibold text-zinc-100">
                    {title}
                </h1>
                <p id={descId} className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    {description}
                </p>
            </div>
            <form
                method="dialog"
                className="flex items-center justify-end gap-2 border-t border-zinc-800/80 bg-[#0c0c0e] px-5 py-3"
            >
                <button
                    type="submit"
                    value="cancel"
                    autoFocus
                    className="rounded-md border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                >
                    Cancel
                </button>
                <button
                    type="submit"
                    value="confirm"
                    className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500 cursor-pointer"
                >
                    {confirmLabel}
                </button>
            </form>
        </dialog>
    );
}
