import React, { useId, useState } from "react";
import axios from "axios";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { loginAdmin } from "../api/admin.ts";
import { useAdminAuthStore } from "../store/useAdminAuthStore.ts";

export function AdminLogin() {
    const setAuth = useAdminAuthStore((s) => s.setAuth);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const emailId = useId();
    const passwordId = useId();
    const errorId = useId();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setLoading(true);
        try {
            const data = await loginAdmin(email.trim(), password);
            if (data.user.role !== "admin") {
                setError("Administrator privileges are required to access this console.");
                return;
            }
            setAuth(data.token, data.user);
        } catch (err) {
            if (axios.isAxiosError(err)) {
                setError(err.response?.data?.error ?? "Invalid credentials or server unreachable.");
            } else {
                setError("Authentication failed.");
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-dvh flex flex-col items-center justify-center p-6 bg-[#09090b] text-zinc-100">
            <div className="w-full max-w-[360px]">
                <div className="mb-6 flex items-center justify-between border-b border-zinc-800/80 pb-4">
                    <div className="flex items-baseline gap-2">
                        <span className="text-base font-semibold tracking-tight text-zinc-100">Matify</span>
                        <span className="text-xs text-zinc-500">Console</span>
                    </div>
                    <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                        Admin
                    </span>
                </div>

                <form
                    onSubmit={handleSubmit}
                    method="post"
                    aria-describedby={error ? errorId : undefined}
                    className="flex flex-col gap-4"
                >
                    <div className="flex flex-col gap-1.5">
                        <label htmlFor={emailId} className="text-xs font-medium text-zinc-300">
                            Email address
                        </label>
                        <input
                            id={emailId}
                            name="email"
                            type="email"
                            required
                            autoFocus
                            autoComplete="username"
                            autoCorrect="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            enterKeyHint="next"
                            value={email}
                            onChange={(e) => {
                                setEmail(e.target.value);
                                if (error) setError(null);
                            }}
                            placeholder="name@domain.com"
                            className="h-9 rounded-md border border-zinc-800 bg-[#0c0c0e] px-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500"
                        />
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label htmlFor={passwordId} className="text-xs font-medium text-zinc-300">
                            Password
                        </label>
                        <div className="relative flex items-center">
                            <input
                                id={passwordId}
                                name="password"
                                type={showPassword ? "text" : "password"}
                                required
                                autoComplete="current-password"
                                enterKeyHint="done"
                                value={password}
                                onChange={(e) => {
                                    setPassword(e.target.value);
                                    if (error) setError(null);
                                }}
                                className="h-9 w-full rounded-md border border-zinc-800 bg-[#0c0c0e] pl-3 pr-9 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500"
                            />
                            <button
                                type="button"
                                aria-pressed={showPassword}
                                aria-label={showPassword ? "Hide password" : "Show password"}
                                onClick={() => setShowPassword((v) => !v)}
                                className="absolute right-1.5 rounded p-1 text-zinc-500 hover:text-zinc-300 cursor-pointer"
                            >
                                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                        </div>
                    </div>

                    {error && (
                        <div
                            id={errorId}
                            role="alert"
                            className="flex items-start gap-2 rounded-md border border-red-900/60 bg-red-950/30 px-3 py-2 text-xs text-red-300"
                        >
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                            <span>{error}</span>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="mt-1 h-9 rounded-md bg-zinc-100 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white disabled:opacity-50 cursor-pointer"
                    >
                        {loading ? "Authenticating..." : "Sign in"}
                    </button>
                </form>
            </div>
        </div>
    );
}
