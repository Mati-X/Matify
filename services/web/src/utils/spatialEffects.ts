export interface LightDropPayload {
    x: number
    y: number
    color? : string
    onImpact: () => void
}

type LightDropListener = (payload: LightDropPayload) => void;
const listeners = new Set<LightDropListener>();

export const subscribeLightDrop = ( listener: LightDropListener) => {
    listeners.add(listener);
    return () => { listeners.delete(listener) };
}

export const emitLightDrop = (payload: LightDropPayload) => {
    if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches || listeners.size === 0)
    {
        payload.onImpact();
        return;
    };
    listeners.forEach( listener => listener(payload) )
}