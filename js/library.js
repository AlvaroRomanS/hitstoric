// Loads the song library from the /songs folder.
// genres.txt lists the genres; each genre file lists songs as "Year | Artist | Title [| itunesId]".

const SONGS_DIR = 'songs/';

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
    const [yearText, artist, title, itunesId] = parts;
    const year = parseInt(yearText, 10);
    if (!year || !artist || !title) {
      problems.push(parts.join(' | '));
      continue;
    }
    songs.push({
      year,
      artist,
      title,
      itunesId: itunesId && /^\d+$/.test(itunesId) ? itunesId : null,
      genre: genre.name,
    });
  }
  if (problems.length) console.warn(`Skipped malformed lines in ${genre.file}:`, problems);
  return songs;
}

// Loads every genre with its songs: [{ id, name, file, songs: [...] }]
export async function loadLibrary() {
  const genres = await loadGenreIndex();
  return Promise.all(
    genres.map(async (genre) => {
      try {
        return { ...genre, songs: await loadGenreSongs(genre) };
      } catch (err) {
        console.warn(err);
        return { ...genre, songs: [], error: err.message };
      }
    })
  );
}
