"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth";
import { api, ApiError } from "./api";
import { message } from "./crm";

export function useApi<T>(path: string | null, revision = 0) {
  const token = useAuth().session?.token;
  const [version, setVersion] = useState(0);
  const [response, setResponse] = useState<{
    key: string;
    path: string;
    token: string;
    data?: T;
    error?: string;
  }>();
  const key = `${version}:${revision}:${path}`;
  const refresh = useCallback(() => setVersion((previous) => previous + 1), []);
  useEffect(() => {
    if (!path || !token) return;
    const controller = new AbortController();
    async function load(route: string, accessToken: string) {
      try {
        const data = await api<T>(route, {
          token: accessToken,
          signal: controller.signal,
        });
        if (!controller.signal.aborted)
          setResponse({ key, path: route, token: accessToken, data });
      } catch (error) {
        if (controller.signal.aborted) return;
        const preserveData =
          error instanceof ApiError &&
          (error.status === 0 || error.status >= 500);
        setResponse((previous) => ({
          key,
          path: route,
          token: accessToken,
          data:
            preserveData &&
            previous?.path === route &&
            previous.token === accessToken
              ? previous.data
              : undefined,
          error: message(error),
        }));
      }
    }
    void load(path, token);
    return () => controller.abort();
  }, [key, path, token]);
  const current =
    response?.path === path && response.token === token ? response : undefined;
  const settled = current?.key === key;
  return {
    data: current?.data,
    error: settled ? current.error : undefined,
    loading: Boolean(path && token && !settled && current?.data === undefined),
    refresh,
  };
}

export function useDebounced(value: string, milliseconds = 300): string {
  const [current, setCurrent] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setCurrent(value), milliseconds);
    return () => window.clearTimeout(timer);
  }, [milliseconds, value]);
  return current;
}
