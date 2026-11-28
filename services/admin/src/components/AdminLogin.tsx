import React, { useState } from "react";
import axios from "axios";
import { ShieldCheck } from "lucide-react";
import { loginAdmin } from "../api/admin.ts";
import { useAdminAuthStore } from "../store/useAdminAuthStore.ts";

export function AdminLogin() {
    const setAuth = useAdminAuthStore((s) => s.setAuth);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setLoading(true);
        try {
            const data = await loginAdmin(email.trim(), password);
            if (data.user.role !== "admin") {
                setError("Admin access required");
                return;
            }
            setAuth(data.token, data.user);
        } catch (err) {
            if (axios.isAxiosError(err)) {
                setError(err.response?.data?.error ?? "Sign in failed");
            } else {
                setError("Sign in failed");
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-neutral-950">
            <div className="w-full max-w-md rounded-2xl bg-neutral-900 border border-white/10 p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-6">
                    <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400">
                        <ShieldCheck className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-white">Matify Studio</h1>
                        <p className="text-xs text-neutral-400">Admin Backstage</p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                    <label className="flex flex-col gap-1.5 text-sm">
                        <span className="text-neutral-300 font-medium">Admin Email</span>
                        <input
                            type="email"
                            required
                            autoFocus
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="admin@matify.local"
                            className="px-3.5 py-2.5 rounded-lg bg-neutral-950 border border-white/10 text-white focus:outline-none focus:border-emerald-400"
                        />
                    </label>
                    <label className="flex flex-col gap-1.5 text-sm">
                        <span className="text-neutral-300 font-medium">Password</span>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="px-3.5 py-2.5 rounded-lg bg-neutral-950 border border-white/10 text-white focus:outline-none focus:border-emerald-400"
                        />
                    </label>

                    {error && (
                        <div className="px-3.5 py-2.5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-sm">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="mt-2 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-semibold transition-colors cursor-pointer"
                    >
                        {loading ? "Signing in..." : "Sign In to Studio"}
                    </button>
                </form>
            </div>
        </div>
    );
}
