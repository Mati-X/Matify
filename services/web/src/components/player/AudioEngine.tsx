import { useEffect, useRef } from "react";
import { usePlayerStore } from "../../store/usePlayerStore";
import { useAuthStore } from "../../store/useAuthStore";
import { EQ_BANDS, useEqualizerStore } from "../../store/useEqualizerStore";
import { recordPlay } from "../../api/tracks";
import { setAudioAnalyser } from "../../utils/audioAnalyserBridge";
import {useHlsAudio, usePrefersReducedMotion} from "@matify/media";

export const AudioEngine = () => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const preampRef = useRef<GainNode | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);

  const enabled = useEqualizerStore((state) => state.enabled);
  const preamp = useEqualizerStore((state) => state.preamp);
  const gains = useEqualizerStore((state) => state.gains);

  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const volume = usePlayerStore((state) => state.volume);
  const isMuted = usePlayerStore((state) => state.isMuted);
  const repeatMode = usePlayerStore((state) => state.repeatMode);
  const handleTrackEnded = usePlayerStore((state) => state.handleTrackEnded);
  const setProgress = usePlayerStore((state) => state.setProgress);
  const seekRequest = usePlayerStore((state) => state.seekRequest);

  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (!currentTrack?.id || !useAuthStore.getState().token) return;
    recordPlay(currentTrack.id).catch(() => {});
  }, [currentTrack?.id]);

  // Inicjalizacja strumienia HLS / natywnego Safari po zmianie utworu
  useHlsAudio(audioRef, currentTrack?.hlsManifestUrl, {
    onManifestParsed: () => {
      if (usePlayerStore.getState().isPlaying) {
        audioRef.current?.play().catch((err) => console.warn("Autoplay zablokowany:", err));
      }
    },
  });

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || audioCtxRef.current) return;

    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.45;
    analyser.minDecibels = -85;
    analyser.maxDecibels = -22;
    const source = ctx.createMediaElementSource(audio);
    const preampNode = ctx.createGain();
    const masterGainNode = ctx.createGain();
    masterGainNode.gain.value = isMuted ? 0 : Math.pow(volume, 1.5) * 0.2;
    const filters = EQ_BANDS.map((band) => {
      const filter = ctx.createBiquadFilter();
      filter.type = "peaking";
      filter.frequency.value = Number(band);
      filter.Q.value = 1.4;
      return filter;
    });

    source.connect(preampNode);
    let prevNode: AudioNode = preampNode;
    for (const filter of filters) {
      prevNode.connect(filter);
      prevNode = filter;
    }
    prevNode.connect(analyser);

    analyser.connect(masterGainNode);
    masterGainNode.connect(ctx.destination);
    analyserRef.current = analyser;
    masterGainRef.current = masterGainNode;
    setAudioAnalyser(analyser);
    audioCtxRef.current = ctx;
    sourceRef.current = source;
    preampRef.current = preampNode;
    filtersRef.current = filters;
  }, []);

  useEffect(() => {
    if (preampRef.current) {
      preampRef.current.gain.value = enabled ? Math.pow(10, preamp / 20) : 1;
    }
    filtersRef.current.forEach((filter, index) => {
      const band = EQ_BANDS[index];
      filter.gain.value = enabled ? (gains[band] ?? 0) : 0;
    });
  }, [enabled, preamp, gains]);

  // Play & Pause
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    if (isPlaying) {
      if (audioCtxRef.current?.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
      audio.play().catch((err) => console.warn("Błąd odtwarzania:", err));
    } else {
      audio.pause();
    }
  }, [isPlaying]);

  useEffect(() => {
    const rootStyle = document.documentElement.style;
    const analyser = analyserRef.current;

    if(!isPlaying || reducedMotion || !analyser) {
      rootStyle.setProperty("--audio-bass", "0");
      rootStyle.setProperty("--audio-vocal", "0");
      return;
    }

    const data = new Uint8Array(analyser.frequencyBinCount);
    let smoothBass = 0;
    let smoothVocal = 0;
    let rafId = 0;

    const tick = () => {
      analyser.getByteFrequencyData(data);
      const rawBass = Math.min(1, ((data[0] + data[1]) / 2 / 255) * 1.45);
      let rawVocalSum = 0;
      for (let i = 2; i <= 16; i++) {
        rawVocalSum += data[i];
      }
      const rawVocal = Math.min(1, (rawVocalSum / (15 * 255)) * 1.65);
      smoothBass = smoothBass * 0.65 + rawBass * 0.35;
      smoothVocal = smoothVocal * 0.65 + rawVocal * 0.35;
      rootStyle.setProperty("--audio-bass", smoothBass.toFixed(3));
      rootStyle.setProperty("--audio-vocal", smoothVocal.toFixed(3));
      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying,reducedMotion]);

  useEffect(() => {
        const rootStyle = document.documentElement.style;
        rootStyle.setProperty("--track-accent", currentTrack?.colorPalette?.vibrant || "#10b981")
      },[currentTrack?.colorPalette]
    )

  // Seek
  useEffect(() => {
    if (audioRef.current && seekRequest) {
      audioRef.current.currentTime = seekRequest.time;
    }
  }, [seekRequest]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.volume = 1;
      audio.muted = false;
    }
    if (masterGainRef.current) {
      masterGainRef.current.gain.value = isMuted ? 0 : Math.pow(volume, 1.5) * 0.2;
    }
  }, [volume, isMuted]);

  return (
    <audio
      crossOrigin={"anonymous"}
      ref={audioRef}
      className="hidden"
      onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime)}
      onLoadedMetadata={(e) => {
        if (e.currentTarget.duration) {
          usePlayerStore.setState({ duration: e.currentTarget.duration });
        }
      }}
      onDurationChange={(e) => {
        if (e.currentTarget.duration) {
          usePlayerStore.setState({ duration: e.currentTarget.duration });
        }
      }}
      onEnded={(e) => {
        if (repeatMode === "one") {
          e.currentTarget.currentTime = 0;
          setProgress(0);
          e.currentTarget.play().catch(() => {});
          return;
        }
        handleTrackEnded();
      }}
    />
  );
};
