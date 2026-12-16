// Loads the song library from the /songs folder.
// genres.txt lists the genres; each genre file lists songs as "Year | Artist | Title | Language [| itunesId]".

const SONGS_DIR = 'songs/';

// Song languages the game knows about. Add more here (and to i18n.js) to support them.
export const SONG_LANGUAGES = ['es', 'en'];

const LANGUAGE_ALIASES = {
  en: 'en', eng: 'en', english: 'en', ingles: 'en', inglés: 'en',
  es: 'es', esp: 'es', spa: 'es', spanish: 'es', espanol: 'es', español: 'es', castellano: 'es',
};

function parseLanguage(text) {
  return LANGUAGE_ALIASES[(text || '').trim().toLowerCase()] || null;
}

function parseLines(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split('|').map((part) => part.trim()));
}

export async function loadGenreIndex() {
  const res = await fetch(SONGS_DIR + 'genres.txt', { cache: 'no-store' });
  if (!res.ok) throw new Error('Could not load songs/genres.txt');
  return parseLines(await res.text())
    .filter((parts) => parts.length >= 2 && parts[0] && parts[1])
    .map(([name, file]) => ({ id: file.replace(/\.txt$/i, ''), name, file }));
}

export async function loadGenreSongs(genre) {
  const res = await fetch(SONGS_DIR + genre.file, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Could not load songs/${genre.file}`);
  const songs = [];
  const problems = [];
  for (const parts of parseLines(await res.text())) {
    const [yearText, artist, title, languageText, itunesId] = parts;
    const year = parseInt(yearText, 10);
    const language = parseLanguage(languageText);
    if (!year || !artist || !title || !language) {
      problems.push(parts.join(' | '));
      continue;
    }
    songs.push({
      year,
      artist,
      title,
      language,
      itunesId: itunesId && /^\d+$/.test(itunesId) ? itunesId : null,
      genre: genre.name,
    });
  }
  if (problems.length) console.warn(`Skipped malformed lines in ${genre.file} (need Year | Artist | Title | en/es):`, problems);
  return { songs, problems };
}

// Loads every genre with its songs: [{ id, name, file, songs: [...] }]
export async function loadLibrary() {
  const genres = await loadGenreIndex();
  return Promise.all(
    genres.map(async (genre) => {
      try {
        const { songs, problems } = await loadGenreSongs(genre);
        return { ...genre, songs, problems };
      } catch (err) {
        console.warn(err);
        return { ...genre, songs: [], problems: [], error: err.message };
      }
    })
  );
}
