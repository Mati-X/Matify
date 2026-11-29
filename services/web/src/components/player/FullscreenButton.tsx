import { Maximize2, Minimize2 } from "lucide-react";
import { useUIStore } from "../../store/useUIStore";

function FullscreenButton() {
    const isFullscreen = useUIStore((s) => s.isFullscreen);
    const toggleFullscreen = useUIStore((s) => s.toggleFullscreen);

    const handleClick = () => {
        if (!isFullscreen && !document.fullscreenElement) {
            document.documentElement.requestFullscreen?.().catch(() => {});
        } else if (isFullscreen && document.fullscreenElement) {
            document.exitFullscreen?.().catch(() => {});
        }
        toggleFullscreen();
    };

    return (
        <button
            onClick={handleClick}
            className={`p-3 rounded-lg transition-colors cursor-pointer ${
                isFullscreen ? "text-emerald-400 bg-neutral-800" : "text-neutral-400 hover:text-white"
            }`}
            title={isFullscreen ? "Wyjdź z pełnego ekranu" : "Pełny ekran"}
        >
            {isFullscreen ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}
        </button>
    );
}

export default FullscreenButton;
