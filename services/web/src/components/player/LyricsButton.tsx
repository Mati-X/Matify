import { Mic2 } from "lucide-react";
import { useUIStore } from "../../store/useUIStore";
import { WaterButton } from "../ui/WaterButton";

function LyricsButton() {
    const isLyricsOpen = useUIStore((s) => s.isLyricsOpen);
    const toggleLyrics = useUIStore((s) => s.toggleLyrics);

    return (
        <WaterButton
            iconEcho
            onClick={toggleLyrics}
            className={`p-3 rounded-lg transition-colors cursor-pointer ${
                isLyricsOpen ? "text-emerald-400 bg-neutral-800" : "text-neutral-400 hover:text-white"
            }`}
            title="Tekst utworu"
        >
            <Mic2 className="size-5" />
        </WaterButton>
    );
}

export default LyricsButton;