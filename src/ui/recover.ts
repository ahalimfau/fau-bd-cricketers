// Getting out of a stale or broken page.
//
// The app is installed as a PWA, so a phone can keep running an old copy of the
// page after a new version is published. Screens are loaded on demand, and the
// old copy asks for script files that no longer exist, which used to leave a
// blank page. When that happens the right move is to drop the old cached copy
// and load the new one, once.

const KEY = 'fau-bd-recovered-at';
/** Don't reload again within this long, so a real outage can't cause a reload loop. */
const COOLDOWN_MS = 60_000;

/** True for the errors a browser raises when a lazily loaded script file can't be fetched. */
export function isChunkError(e: unknown): boolean {
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e ?? '');
  return /dynamically imported module|importing a module script failed|error loading dynamically|loading (css )?chunk [\w-]+ failed|ChunkLoadError|Unable to preload/i.test(msg);
}

function recentlyRecovered(): boolean {
  try {
    const at = Number(sessionStorage.getItem(KEY));
    return Number.isFinite(at) && at > 0 && Date.now() - at < COOLDOWN_MS;
  } catch {
    return false;
  }
}

/** Clears the cached copy of the app and the old service worker, then reloads. */
export async function hardReload(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // Reloading below is still worth doing.
  }
  window.location.reload();
}

/**
 * Called when a script file failed to load. Reloads automatically, but only
 * once a minute. Returns true if it started a reload.
 */
export function recoverFromStaleApp(): boolean {
  if (recentlyRecovered()) return false;
  try {
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // No storage (private mode): reload anyway, the cooldown just can't be kept.
  }
  void hardReload();
  return true;
}
