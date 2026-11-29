import { create } from 'zustand';

export type TabType = 'home' | 'album' | 'playlist' | 'artist' | 'user' | 'favorites' | 'settings';

export interface Tab {
    id: string;
    title: string;
    type: TabType;
    entityId? : string;
}

interface UIStore {
    isSearching: boolean;
    openSearch: () => void;
    closeSearch: () => void;
    isLyricsOpen: boolean;
    toggleLyrics: () => void;
    closeLyrics: () => void;
    isFullscreen: boolean;
    toggleFullscreen: () => void;
    closeFullscreen: () => void;
    tabs: Tab[];
    activeTabId: string;
    isQueueOpen: boolean;
    openTab: (tab: Tab) => void;
    closeTab: (tabId: string) => void;
    setActiveTab: (tabId: string) => void;
    toogleQueue: () => void;
    closeQueue: () => void;
}

export const useUIStore = create<UIStore>((set) => ({
    isSearching: false,
    openSearch: () => set({isSearching: true}),
    closeSearch: () => set({isSearching: false}),
    isLyricsOpen: false,
    toggleLyrics: () => set((s) => ({isLyricsOpen: !s.isLyricsOpen})),
    closeLyrics: () => set({isLyricsOpen: false}),
    isFullscreen: false,
    toggleFullscreen: () => set((s) => ({isFullscreen: !s.isFullscreen})),
    closeFullscreen: () => set({isFullscreen: false}),
    tabs: [{id: 'home', title: 'Home', type: 'home'}],
    activeTabId: 'home',
    openTab: (tab: Tab) =>
        set((s) => ({
            tabs: s.tabs.some((t) => t.id === tab.id) ? s.tabs : [...s.tabs, tab],
            activeTabId: tab.id,
        })),
    closeTab: (tabId: string) =>
        set((s) => {
            const nextTabs = s.tabs.filter((tab) => tab.id !== tabId);
            const nextActive =
                s.activeTabId === tabId
                    ? nextTabs[nextTabs.length - 1]?.id ?? 'home'
                    : s.activeTabId;
            return { tabs: nextTabs, activeTabId: nextActive };
        }),
    setActiveTab: (tabId: string) => set({activeTabId: tabId}),
    toogleQueue: () => set((s) => ({isQueueOpen: !s.isQueueOpen})),
    closeQueue: () => set({isQueueOpen: false}),
    isQueueOpen: false,
}));