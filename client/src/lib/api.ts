import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

// Keep access token strictly in memory to avoid exposing tokens in persistent storage.
let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let sessionExpiredHandler: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function clearAccessToken() {
  inMemoryAccessToken = null;
}

export function registerSessionExpiredHandler(handler: (() => void) | null) {
  sessionExpiredHandler = handler;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 35000, // Accommodates Render Free tier cold-start wakeups
  headers: {
    'Content-Type': 'application/json',
  },
});

const AUTH_ENDPOINTS_NO_REFRESH = ['/auth/login', '/auth/refresh', '/auth/logout', '/auth/forgot-password'];

function shouldSkipRefresh(url?: string): boolean {
  if (!url) return false;
  return AUTH_ENDPOINTS_NO_REFRESH.some((endpoint) => url.includes(endpoint));
}

/**
 * Single-flight refresh call using the server's HTTP-only refreshToken cookie.
 * Concurrent 401 responses await the same in-flight refresh promise so token
 * rotation never triggers duplicate-use revocation.
 */
export async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = axios
    .post(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true })
    .then((res) => {
      if (res.data?.success && res.data?.data?.accessToken) {
        const nextToken = res.data.data.accessToken as string;
        setAccessToken(nextToken);
        return nextToken;
      }
      return null;
    })
    .catch(() => {
      clearAccessToken();
      return null;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

api.interceptors.request.use((config) => {
  if (inMemoryAccessToken && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !shouldSkipRefresh(originalRequest.url)
    ) {
      originalRequest._retry = true;
      const newToken = await refreshAccessToken();

      if (newToken) {
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      }

      clearAccessToken();
      localStorage.removeItem('salesflow_authenticated');
      sessionExpiredHandler?.();
    }

    return Promise.reject(error);
  }
);

export default api;
