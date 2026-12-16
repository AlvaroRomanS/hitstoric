// Pure game helpers, kept free of networking and DOM so the rules are easy to change later.

export const MODES = {
  turns: { id: 'turns', name: 'Take turns', blurb: 'Each player gets their own song, one at a time.' },
  together: { id: 'together', name: 'All at once', blurb: 'Everyone places the same song in their own timeline.' },
};

export function shuffle(list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Builds a shuffled deck from the selected genres, dropping duplicates that appear in several genres.
export function buildDeck(library, genreIds) {
  const seen = new Set();
  const songs = [];
  for (const genre of library) {
    if (!genreIds.includes(genre.id)) continue;
    for (const song of genre.songs) {
      const key = `${song.artist}|${song.title}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      songs.push(song);
    }
  }
  return shuffle(songs);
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

export function cardOf(song) {
  return { year: song.year, artist: song.artist, title: song.title };
}

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export function makeRoomCode() {
  let code = '';
  for (let i = 0; i < 4; i++) code += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
  return code;
}

export function makeId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
