// Peer-to-peer connection helpers (PeerJS). The host's browser is the "server":
// players connect directly to it. PeerJS's free public broker is only used to find each other.

/* global Peer */

const ID_PREFIX = 'needledrop-v1-';

export function hostPeerId(code) {
  return ID_PREFIX + code.toUpperCase();
}

// Opens the host peer for a room code. Rejects with { taken: true } if that code is in use.
export function openHostPeer(code) {
  return new Promise((resolve, reject) => {
    const peer = new Peer(hostPeerId(code));
    let opened = false;
    peer.on('open', () => {
      opened = true;
      resolve(peer);
    });
    peer.on('error', (err) => {
      if (!opened) {
        peer.destroy();
        reject(err.type === 'unavailable-id' ? { taken: true } : err);
      } else {
        console.warn('Peer error', err);
      }
    });
    // If the link to the broker drops, existing player connections keep working; reconnect so new players can join.
    peer.on('disconnected', () => {
      if (!peer.destroyed) setTimeout(() => !peer.destroyed && peer.reconnect(), 1000);
    });
  });
}

// Opens an anonymous peer for a player.
export function openPlayerPeer() {
  return new Promise((resolve, reject) => {
    const peer = new Peer();
    peer.on('open', () => resolve(peer));
    peer.on('error', reject);
  });
}

// Requests the screen to stay awake (supported on most modern phones and browsers).
export async function keepScreenAwake() {
  if (!('wakeLock' in navigator)) return;
  const request = async () => {
    try {
      await navigator.wakeLock.request('screen');
    } catch {
      /* not allowed right now: ignore */
    }
  };
  await request();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') request();
  });
}
