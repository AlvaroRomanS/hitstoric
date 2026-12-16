// Finds a free 30-second preview for a song using the iTunes Search API (no account or key needed).
// Results are cached in localStorage so each song is only looked up once per device.

const CACHE_KEY = 'needledrop.previewCache.v3';
// Words in a track title that mean it isn't the original recording (English and Spanish, accents removed).
const BAD_WORDS = [
  'live', 'karaoke', 'instrumental', 'remix', 'rmx', 'cover', 'tribute', 'acoustic', 'unplugged', 'demo', 'edit',
  'version', 'mix', 'sped up', 'slowed', 'directo', 'vivo', 'acustico', 'concierto', 'remezcla',
];
// Apple's song catalog differs per country store. Spanish songs look in the Spanish store first;
// if the first store has no clean match, the others are tried too.
const STOREFRONTS = { es: ['ES', 'US', 'GB'], default: ['US', 'GB', 'ES'] };
const CLEAN_SCORE = 15; // exact-ish title + artist with no "remix/live/…" penalty

let cache = {};
try {
  cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
} catch {
  cache = {};
}

function saveCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* storage full or unavailable: ignore */
  }
}

function normalize(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\b(feat|ft|featuring|with)\b.*$/, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function scoreCandidate(song, track) {
  if (!track.previewUrl) return -Infinity;
  const wantTitle = normalize(song.title);
  const wantArtist = normalize(song.artist);
  const title = normalize(track.trackName || '');
  const artist = normalize(track.artistName || '');
  const plain = (text) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const fullTitle = plain(track.trackName || '');
  const album = plain(track.collectionName || '');

  let score = 0;
  if (title === wantTitle) score += 10;
  else if (title.includes(wantTitle) || wantTitle.includes(title)) score += 5;
  else return -Infinity;

  if (artist === wantArtist) score += 8;
  else if (artist.includes(wantArtist) || wantArtist.includes(artist)) score += 5;
  else score -= 6;

  const requested = plain(song.title);
  for (const word of BAD_WORDS) {
    const re = new RegExp(`\\b${word}\\b`);
    if (re.test(fullTitle) && !re.test(requested)) score -= 6;
  }
  if (fullTitle.includes(' / ') && !requested.includes(' / ')) score -= 12; // medleys
  if (/karaoke|tribute|made famous|in the style of|cover/.test(album)) score -= 15;
  if (/\blive\b|en vivo|en directo|concierto|unplugged|\bmtv\b/.test(album)) score -= 4;
  return score;
}

function toPreview(track) {
  return {
    previewUrl: track.previewUrl,
    artworkUrl: (track.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
    trackName: track.trackName,
    artistName: track.artistName,
  };
}

async function itunes(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`iTunes responded ${res.status}`);
  return (await res.json()).results || [];
}

// Returns { previewUrl, artworkUrl, trackName, artistName } or null if nothing playable was found.
export async function findPreview(song) {
  const key = song.itunesId ? `id:${song.itunesId}` : `${song.artist}|${song.title}`.toLowerCase();
  if (cache[key] !== undefined) return cache[key];

  let result = null;
  if (song.itunesId) {
    const tracks = await itunes(`https://itunes.apple.com/lookup?id=${song.itunesId}&entity=song`);
    const track = tracks.find((t) => t.previewUrl);
    result = track ? toPreview(track) : null;
  } else {
    const term = encodeURIComponent(`${song.artist} ${song.title}`);
    let best = null;
    let bestScore = 4; // minimum score to accept a match at all
    for (const country of STOREFRONTS[song.language] || STOREFRONTS.default) {
      const tracks = await itunes(`https://itunes.apple.com/search?term=${term}&media=music&entity=song&limit=25&country=${country}`);
      for (const track of tracks) {
        const score = scoreCandidate(song, track);
        if (score > bestScore) {
          best = track;
          bestScore = score;
        }
      }
      if (bestScore >= CLEAN_SCORE) break;
    }
    result = best ? toPreview(best) : null;
  }

  // Only cache successes, so a temporary network problem doesn't hide a song forever.
  if (result) {
    cache[key] = result;
    saveCache();
  }
  return result;
}
