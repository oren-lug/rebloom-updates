// Live updates. On every launch: tell the updater this version started fine, then look for a newer game
// build. A newer build downloads in the background and is switched in the next time the app is opened.
// Only the build number is fetched; nothing about the player is sent.
// The build workflow replaces the next line's 0 with its run number (keep it exactly as written).
const WEB_BUILD=0;
export { WEB_BUILD };
export const UPDATES_URL = 'https://oren-lug.github.io/rebloom-updates/latest.json';

// plugins: window.Capacitor?.Plugins. Resolves to 'none' | 'queued' | 'needs-apk' | 'offline'.
export async function checkForUpdate(plugins, fetchFn) {
  const U = plugins?.CapacitorUpdater;
  if (!U) return 'none';
  try { await U.notifyAppReady(); } catch (e) {}
  try {
    const m = await (await fetchFn(UPDATES_URL + '?t=' + Date.now(), { cache: 'no-store' })).json();
    if (!(m.build > WEB_BUILD)) return 'none';
    const info = await plugins.App.getInfo();
    if (+info.build < (m.minNative | 0)) return 'needs-apk';
    const have = (await U.list()).bundles || [];
    if (have.some(b => b.version === String(m.build) && b.status !== 'error')) return 'none';
    const b = await U.download({ url: m.url, version: String(m.build) });
    await U.next({ id: b.id });
    return 'queued';
  } catch (e) {
    return 'offline'; // offline or no update: keep playing the current version
  }
}
