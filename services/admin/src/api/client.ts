import axios from "axios";
import { useAdminAuthStore } from "../store/useAdminAuthStore.ts";

export const api = axios.create({
    baseURL: "/api",
});

api.interceptors.request.use((config) => {
    const token = useAdminAuthStore.getState().token;
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (res) => res,
    (err) => {
        if (err.response?.status === 401 && useAdminAuthStore.getState().token) {
            useAdminAuthStore.getState().logout();
        }
        return Promise.reject(err);
    }
);
