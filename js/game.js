// Pure game helpers, kept free of networking and DOM so the rules are easy to change later.

// Mode names and descriptions live in i18n.js under mode.<id> and mode.<id>.blurb.
export const MODES = ['turns', 'together', 'guess'];

// "Guess the year" mode: points for how close a guess is to the release year.
export const GUESS_MAX_POINTS = 10;
export function guessPoints(guess, year) {
  return Math.max(0, GUESS_MAX_POINTS - Math.abs(guess - year)); // 10 for the exact year, 1 less per year off
}

export function shuffle(list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Builds one shuffled pile of songs per selected language, from the selected genres and,
// optionally, only songs released within `years` ([from, to], inclusive).
// Songs listed in several genres are only included once.  →  { es: [...], en: [...] }
export function buildPools(library, genreIds, languages, years = null) {
  const pools = Object.fromEntries(languages.map((lang) => [lang, []]));
  const seen = new Set();
  for (const genre of library) {
    if (!genreIds.includes(genre.id)) continue;
    for (const song of genre.songs) {
      if (!pools[song.language]) continue;
      if (years && (song.year < years[0] || song.year > years[1])) continue;
      const key = `${sameSongKey(song.artist)}|${sameSongKey(song.title)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pools[song.language].push(song);
    }
  }
  for (const lang of Object.keys(pools)) pools[lang] = shuffle(pools[lang]);
  return pools;
}

export function poolsSize(pools) {
  return Object.values(pools).reduce((sum, pile) => sum + pile.length, 0);
}

// Draws the next song. `weights` gives each language's chance, e.g. { es: 70, en: 30 }.
// When a language runs out, the remaining ones are used.
export function drawSong(pools, weights) {
  const available = Object.keys(pools).filter((lang) => pools[lang].length);
  if (!available.length) return null;
  const total = available.reduce((sum, lang) => sum + Math.max(0, weights[lang] ?? 0), 0);
  if (total <= 0) {
    const lang = available[Math.floor(Math.random() * available.length)];
    return pools[lang].pop();
  }
  let roll = Math.random() * total;
  for (const lang of available) {
    roll -= Math.max(0, weights[lang] ?? 0);
    if (roll < 0) return pools[lang].pop();
  }
  return pools[available[available.length - 1]].pop();
}

// A timeline is kept sorted by year. A slot index i means "before the card currently at i"
// (0 = before everything, timeline.length = after everything).
export function isCorrectPlacement(timeline, index, year) {
  const before = timeline[index - 1];
  const after = timeline[index];
  return (!before || before.year <= year) && (!after || year <= after.year);
}

export function insertCard(timeline, card) {
  const copy = timeline.slice();
  let i = 0;
  while (i < copy.length && copy[i].year <= card.year) i++;
  copy.splice(i, 0, card);
  return copy;
}

// `art` is the album cover URL, when known.
export function cardOf(song, art = null) {
  return { year: song.year, artist: song.artist, title: song.title, art };
}

// Room codes are 5 digits, easy to type on a phone's number pad.
export function makeRoomCode() {
  return String(Math.floor(Math.random() * 100000)).padStart(5, '0');
}

export function makeId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

// ---------- Naming the artist and song (optional bonus) ----------

export const NAME_BONUS_POINTS = 5; // per correct name, in Guess the year

// Reduces a name to its core so small differences don't matter: capitals, accents,
// punctuation, "the", "&"/"and", "feat. …", and version tags like "(Live)" or "- Remastered 2011".
export function normalizeName(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // accents
    .replace(/\s[-–—]\s.*$/, '') // " - Remastered", " - 2013 Version"
    .replace(/[([{].*?[)\]}]/g, ' ') // "(feat. X)", "[Live]"
    .replace(/\b(feat|ft|featuring)\b\.?.*$/, '') // "feat. X" without brackets
    .replace(/&/g, ' and ')
    .replace(/\by\b/g, ' and ') // Spanish "y" between names
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/^\s*the\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = temp;
    }
  }
  return row[b.length];
}

// True when `guess` is close enough to `answer`: the same after normalizing,
// allowing 1 typo in names up to 8 letters and 2 in longer ones (none in very short names).
function closeEnough(guess, answer) {
  const g = normalizeName(guess).replace(/ /g, '');
  const a = normalizeName(answer).replace(/ /g, '');
  if (!g || !a) return false;
  const allowed = a.length <= 4 ? 0 : a.length <= 8 ? 1 : 2;
  return editDistance(g, a) <= allowed;
}

export function titleMatches(guess, title) {
  return closeEnough(guess, title);
}

// For songs by several artists ("Willie Colón & Rubén Blades"), naming any one of them counts.
export function artistMatches(guess, artist) {
  if (closeEnough(guess, artist)) return true;
  const parts = String(artist).split(/\s*(?:&|,|;|\band\b|\by\b|\bfeat\.?|\bft\.?|\bwith\b|\bx\b)\s*/i);
  return parts.length > 1 && parts.some((part) => part.trim() && closeEnough(guess, part));
}

// A player's score in the timeline modes: the cards they won. The free starting card doesn't count.
export function cardsWon(timeline) {
  return Math.max(0, (timeline?.length ?? 0) - 1);
}

// For spotting the same song listed twice: ignores capitals, accents, punctuation and
// "&" / "and" / "y", so "Fito & Fitipaldis" and "Fito y Fitipaldis" count as one artist.
function sameSongKey(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/\b(y|and)\b/g, ' and ')
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}
