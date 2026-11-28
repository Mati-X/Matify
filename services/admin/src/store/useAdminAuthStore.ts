import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User } from "@matify/types";

interface AdminAuthStore {
    token: string | null;
    user: User | null;
    setAuth: (token: string, user: User) => void;
    logout: () => void;
}

export const useAdminAuthStore = create<AdminAuthStore>()(
    persist(
        (set) => ({
            token: null,
            user: null,
            setAuth: (token, user) => set({ token, user }),
            logout: () => set({ token: null, user: null }),
        }),
        {
            name: "matify-admin-auth",
        }
    )
);
