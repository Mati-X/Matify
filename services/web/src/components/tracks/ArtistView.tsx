import TrackList from "./TrackList.tsx";
import {useEffect, useMemo, useState} from "react";
import {type ArtistProfile, getArtistProfile, getTracks} from "../../api/tracks.ts";
import {type Track, usePlayerStore} from "../../store/usePlayerStore.ts";
import {useUIStore} from "../../store/useUIStore.ts";
import {Disc3, Dot, Play, Shuffle} from "lucide-react";
import {formatDuration, parseArtists} from "../../utils/trackFormatters.ts";

interface ArtistAlbumSummary {
    name: string;
    coverUrl: string | null;
    trackCount: number;
}

function AlbumGridSection({
    title,
    albums,
    onOpenAlbum,
}: {
    title: string;
    albums: ArtistAlbumSummary[];
    onOpenAlbum: (albumName: string) => void;
}) {
    if (albums.length === 0) return null;

    return (
        <section className="px-8 py-6">
            <h2 className="text-xl font-bold text-white mb-4">{title}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {albums.map((album) => (
                    <button
                        key={album.name}
                        type="button"
                        onClick={() => onOpenAlbum(album.name)}
                        className="group flex flex-col gap-2.5 p-3 rounded-xl bg-neutral-900/60 hover:bg-neutral-800/80 border border-white/5 text-left transition-colors cursor-pointer"
                    >
                        <div className="w-full aspect-square rounded-lg overflow-hidden bg-neutral-800 flex items-center justify-center shadow-lg">
                            {album.coverUrl ? (
                                <img
                                    src={album.coverUrl}
                                    alt={album.name}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                            ) : (
                                <Disc3 className="w-10 h-10 text-neutral-500" />
                            )}
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">{album.name}</p>
                            <p className="text-xs text-neutral-400 mt-0.5">{album.trackCount} tracks</p>
                        </div>
                    </button>
                ))}
            </div>
        </section>
    );
}


export default function ArtistView({artistName } : {artistName: string} ) {

    const [tracks, setTracks] = useState<Track[]>( [] )
    const [artistProfile, setArtistProfile] = useState<ArtistProfile | null>(null)

    useEffect(() => {
        getTracks().then(tracks => setTracks(tracks))
        getArtistProfile(artistName).then(setArtistProfile).catch(() => setArtistProfile(null))
    }, [artistName])

    const artistTracks = useMemo(() => tracks.filter((t) => parseArtists(t.artist).includes(artistName)), [tracks,artistName]);

    const firstTrack : Track | undefined = artistTracks[0]

    const setTrack = usePlayerStore((state) => state.setTrack)
    const playShuffled = usePlayerStore((state) => state.playShuffled)
    const openTab = useUIStore((state) => state.openTab)

    const { ownAlbums, featuredAlbums } = useMemo(() => {
        const albumMap = new Map<string, { coverUrl: string | null; trackCount: number; isMain: boolean; isFeatured: boolean }>();

        for (const t of tracks) {
            if (!t.album) continue;
            const parsed = parseArtists(t.artist);
            const isMainOnTrack = parsed[0] === artistName;
            const isFeatOnTrack = parsed.slice(1).includes(artistName);

            const entry = albumMap.get(t.album) ?? {
                coverUrl: t.coverUrl ?? null,
                trackCount: 0,
                isMain: false,
                isFeatured: false,
            };
            entry.trackCount += 1;
            if (!entry.coverUrl && t.coverUrl) entry.coverUrl = t.coverUrl;
            if (isMainOnTrack) entry.isMain = true;
            if (isFeatOnTrack) entry.isFeatured = true;
            albumMap.set(t.album, entry);
        }

        const own: ArtistAlbumSummary[] = [];
        const featured: ArtistAlbumSummary[] = [];

        for (const [name, info] of albumMap.entries()) {
            if (info.isMain) {
                own.push({ name, coverUrl: info.coverUrl, trackCount: info.trackCount });
            } else if (info.isFeatured) {
                featured.push({ name, coverUrl: info.coverUrl, trackCount: info.trackCount });
            }
        }

        return { ownAlbums: own, featuredAlbums: featured };
    }, [tracks, artistName]);

    const handleOpenAlbum = (albumName: string) => {
        openTab({
            id: `album:${albumName}`,
            title: albumName,
            type: "album",
            entityId: albumName,
        });
    };

    const totalDurationMs = artistTracks.reduce((acc, track) => acc + (track.durationMs ?? 0), 0)
    const accentColor = firstTrack?.colorPalette?.vibrant ?? "#10b981"
    const heroImage = artistProfile?.imageUrl ?? firstTrack?.coverUrl ?? undefined


    return (<div className={'flex-1'}>
        <div className={'relative overflow-hidden h-105 p-8'}>
            <div className={'absolute w-full h-full left-0 top-0 blur-3xl inset-0 pointer-events-none'}>
                {heroImage && (
                    <img src={heroImage} alt={artistName} className="w-full h-full object-cover blur-2xl scale-125 opacity-45" />
                )}
            </div>

            <div className={'absolute w-full h-full left-0 top-0 bg-gradient-to-b from-black/10 via-neutral-950/55 to-neutral-950 inset-0 pointer-events-none'}></div>
            <div className={'flex items-stretch gap-10 h-full'}>
                {heroImage && (
                    <img src={heroImage} alt={artistName} className={'h-full aspect-square shrink-0 z-10 rounded-xl shadow-2xl object-cover'} />
                )}

                <div className={'flex flex-col justify-between gap-4 z-10'}>
                    <div></div>
                    <div className={'gap-4 flex flex-col'}>
                        <span className={'text-6xl font-black'}>{artistName}</span>
                        <div className={'px-1 flex items-center gap-2 text-lg text-neutral-400'}>
                            <span className={'flex items-center'}>{artistTracks.length} tracks <Dot/> {formatDuration(totalDurationMs, true)}</span>
                        </div>
                    </div>
                    <div className={'flex gap-4'}>
                        <button
                            className={`text-black items-center justify-center flex gap-3 font-bold w-48 h-12 rounded-full`}
                            style={{
                                backgroundColor: accentColor
                            }}
                            onClick={() => {
                                if(firstTrack)
                                    setTrack(firstTrack, artistTracks)
                            }}
                        >
                            <Play fill={'currentColor'}/>Play
                        </button>
                        <button
                            className={'text-white items-center justify-center flex gap-3 font-bold w-48 h-12 rounded-full bg-neutral-900'}
                            onClick={() => {
                                playShuffled(artistTracks)
                            }}
                        >
                            <Shuffle/>Shuffle
                        </button>
                    </div>
                </div>
            </div>
        </div>
        <TrackList tracks={artistTracks} variant={'artist'}/>
        <AlbumGridSection title="Albums" albums={ownAlbums} onOpenAlbum={handleOpenAlbum} />
        <AlbumGridSection title="Appears On" albums={featuredAlbums} onOpenAlbum={handleOpenAlbum} />
    </div>)
}