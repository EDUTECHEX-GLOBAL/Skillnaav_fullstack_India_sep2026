import { lazy } from "react";

const CHUNK_RELOAD_KEY = "edutechex_chunk_reload_at";
const RELOAD_COOLDOWN_MS = 15000;

export const isChunkLoadError = (error) => {
  if (!error) return false;
  const name = String(error.name || "");
  const message = String(error.message || error);
  return (
    name === "ChunkLoadError" ||
    message.includes("Loading chunk") ||
    message.includes("Loading CSS chunk") ||
    message.includes("Failed to fetch dynamically imported module") ||
    message.includes("Importing a module script failed") ||
    message.includes("Unexpected token '<'")
  );
};

export const triggerSafeChunkReload = () => {
  if (typeof window === "undefined") return false;
  try {
    const lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || "0");
    const now = Date.now();
    if (!lastReload || now - lastReload > RELOAD_COOLDOWN_MS) {
      window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
      window.location.reload();
      return true;
    }
  } catch (e) {
    // Ignore sessionStorage errors in restricted browser contexts
  }
  return false;
};

/**
 * Wraps React.lazy with an automatic retry for transient dev recompiles
 * and a guarded reload if a stale chunk URL is requested after rebuild/deploy.
 */
const lazyWithRetry = (importer) =>
  lazy(async () => {
    try {
      const module = await importer();
      if (typeof window !== "undefined") {
        try {
          window.sessionStorage.removeItem(CHUNK_RELOAD_KEY);
        } catch (e) {
          // Ignore storage errors
        }
      }
      return module;
    } catch (firstError) {
      if (!isChunkLoadError(firstError)) {
        throw firstError;
      }

      // Brief retry handles transient dev-server recompilation before reloading
      await new Promise((resolve) => setTimeout(resolve, 350));
      try {
        return await importer();
      } catch (retryError) {
        if (isChunkLoadError(retryError)) {
          triggerSafeChunkReload();
        }
        throw retryError;
      }
    }
  });

export default lazyWithRetry;
