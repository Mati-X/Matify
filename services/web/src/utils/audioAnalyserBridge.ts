let sharedAnalyser: AnalyserNode | null = null;

export function setAudioAnalyser(analyser: AnalyserNode | null): void {
    sharedAnalyser = analyser;
}

export function getAudioAnalyser(): AnalyserNode | null {
    return sharedAnalyser;
}
