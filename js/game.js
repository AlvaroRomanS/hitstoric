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
      const key = `${song.artist}|${song.title}`.toLowerCase();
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
