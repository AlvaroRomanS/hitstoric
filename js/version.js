// Keeps every screen on the latest version of the game.
//
// GitHub Pages lets browsers reuse their saved copy of each file for 10 minutes, so a
// page opened just before an update can run old code next to a host that has the new
// code. Raise APP_VERSION by 1 with every update that's published; pages then notice
// they're behind (at start-up, or when the host reports a newer version), fetch fresh
// copies of their files and reload.

export const APP_VERSION = 5;

const GUARD_KEY = 'needledrop.updatedTo';

// Fills every element marked data-app-version with "v3" etc., so players can check they match the host.
export function showVersion() {
  document.querySelectorAll('[data-app-version]').forEach((el) => (el.textContent = `v${APP_VERSION}`));
}

// Fetches fresh copies of every file this page loaded from this site, then reloads.
// It only tries once per version, so an unreachable file can't cause a reload loop.
export async function updateAndReload(version) {
  if (sessionStorage.getItem(GUARD_KEY) === String(version)) return;
  sessionStorage.setItem(GUARD_KEY, String(version));
  const files = new Set([location.href.split('#')[0]]);
  for (const entry of performance.getEntriesByType('resource')) {
    if (entry.name.startsWith(location.origin)) files.add(entry.name);
  }
  await Promise.all([...files].map((url) => fetch(url, { cache: 'reload' }).catch(() => {})));
  location.reload();
}

// At start-up: compares this page's version with the one on the server.
export async function checkForUpdate() {
  try {
    const res = await fetch(new URL('version.js', import.meta.url), { cache: 'no-cache' });
    const latest = Number((await res.text()).match(/APP_VERSION = (\d+)/)?.[1]);
    if (latest > APP_VERSION) await updateAndReload(latest);
  } catch {
    // Offline or blocked: carry on with the version we have.
  }
}
