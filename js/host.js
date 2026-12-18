// Host ("room master") screen. This browser holds the official game state, plays the audio,
// and sends each player a view of the game through the relay (see net.js).

import { loadLibrary, SONG_LANGUAGES } from './library.js';
import { findPreview } from './preview.js';
import { MODES, buildPools, poolsSize, drawSong, isCorrectPlacement, insertCard, cardOf, guessPoints, cardsWon, artistMatches, titleMatches, NAME_BONUS_POINTS, makeRoomCode, makeId } from './game.js';
import { openHostRoom, keepScreenAwake } from './net.js';
import { APP_VERSION, checkForUpdate, showVersion } from './version.js';
import { $, DISC_ICON, decadeOf, escapeHtml, namedHtml, show, timelineHtml, toast } from './ui.js';
import { t, getLang, onLangChange, applyTranslations, mountLanguagePicker, flagSvg, offText } from './i18n.js';

/* global qrcode */

const SETTINGS_KEY = 'needledrop.hostSettings.v1';
const AUTO_REVEAL_DELAY_MS = 1200;
// Choices for the wait before the next song starts on its own, in seconds.
const AUTO_NEXT_STEPS = [3, 5, 8, 10, 15, 20, 30, 45, 60];

const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {};
  } catch {
    return {};
  }
})();

const state = {
  code: null,
  phase: 'lobby', // lobby | playing | ended
  mode: MODES.includes(saved.mode) ? saved.mode : 'turns',
  target: saved.target || 10,
  genreIds: saved.genreIds || null, // null = all genres
  songLanguages: (saved.songLanguages || SONG_LANGUAGES).filter((l) => SONG_LANGUAGES.includes(l)),
  spanishShare: Number.isFinite(saved.spanishShare) ? saved.spanishShare : 50, // % of Spanish songs when both are on
  years: Array.isArray(saved.years) ? saved.years : null, // [from, to]; null = every year in the library
  autoNext: saved.autoNext === true, // go to the next song on its own after a reveal everyone took part in
  autoNextSeconds: AUTO_NEXT_STEPS.includes(saved.autoNextSeconds) ? saved.autoNextSeconds : 10,
  // "Guess the year" mode: win by reaching a score first, or by the best score after a number of songs.
  guessWin: saved.guessWin === 'songs' ? 'songs' : 'points',
  pointsTarget: Number.isInteger(saved.pointsTarget) ? saved.pointsTarget : 50,
  songsTarget: Number.isInteger(saved.songsTarget) ? saved.songsTarget : 10,
  songsPlayed: 0, // songs revealed so far in this game
  // Take turns mode: play the song on the host screen, or on the phone of the player whose turn it is.
  songOn: saved.songOn === 'player' ? 'player' : 'host',
  nameBonus: saved.nameBonus === true, // players may also name the artist and song for a bonus
  players: [], // { id, token, name, connected, timeline }
  pools: {}, // { es: [...songs], en: [...songs] } still to be drawn
  round: null, // { num, song, preview, activeId, placements, revealed, results }
  roundCount: 0,
  turnIndex: 0,
  skipped: [],
  winners: [],
};

let library = [];
let libraryYears = [1950, 2025]; // earliest and latest year in the song lists, set after loading
const conns = new Map(); // playerId -> connection
let upcoming = null; // Promise<{ song, preview } | null> for the next round
let autoRevealTimer = null;
let autoNextTimer = null; // counts down to the next song after a reveal
let autoNextAt = 0; // when it fires (ms), for the countdown on the button

const audio = $('#audio');

// ---------- Setup ----------

async function init() {
  checkForUpdate();
  showVersion();
  applyTranslations();
  mountLanguagePicker($('#lang-picker'));
  try {
    $('#loading-text').textContent = t('host.loadingSongs');
    library = await loadLibrary();
    if (!state.genreIds) state.genreIds = library.map((g) => g.id);
    state.genreIds = state.genreIds.filter((id) => library.some((g) => g.id === id));
    const allYears = library.flatMap((g) => g.songs.map((s) => s.year));
    if (allYears.length) libraryYears = [Math.min(...allYears), Math.max(...allYears)];
    const [lo, hi] = state.years || libraryYears;
    const clamp = (y) => Math.min(libraryYears[1], Math.max(libraryYears[0], y));
    state.years = [clamp(Math.min(lo, hi)), clamp(Math.max(lo, hi))];

    $('#loading-text').textContent = t('host.openingRoom');
    const room = await openHostRoom(makeRoomCode, handleConnection);
    state.code = room.code;
    keepScreenAwake();

    setupLobbyControls();
    setupGameControls();
    renderInvite();
    render();
    // The host's language is everyone's language: re-render here and on every phone.
    onLangChange(() => {
      renderInvite();
      broadcast();
    });
  } catch (err) {
    console.error(err);
    $('#error-text').textContent = err.code ? t(`net.${err.code}`) : err.message || String(err);
    show('error');
  }
}

function saveSettings() {
  localStorage.setItem(
    SETTINGS_KEY,
    JSON.stringify({
      mode: state.mode,
      target: state.target,
      genreIds: state.genreIds,
      songLanguages: state.songLanguages,
      spanishShare: state.spanishShare,
      years: state.years,
      autoNext: state.autoNext,
      autoNextSeconds: state.autoNextSeconds,
      guessWin: state.guessWin,
      pointsTarget: state.pointsTarget,
      songsTarget: state.songsTarget,
      songOn: state.songOn,
      nameBonus: state.nameBonus,
    })
  );
}

function inviteUrl() {
  const base = location.href.replace(/[^/]*([?#].*)?$/, '');
  return `${base}play.html?room=${state.code}&lang=${getLang()}`;
}

function renderInvite() {
  const url = inviteUrl();
  $('#room-code').textContent = state.code;
  $('#invite-link').value = url;
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  $('#qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });

  if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    const warning = $('#local-warning');
    warning.hidden = false;
    warning.textContent = t('host.localWarning');
  }
}

// ---------- Networking ----------

function handleConnection(conn) {
  conn.on('data', (msg) => handleMessage(conn, msg));
  conn.on('close', () => handleClose(conn));
  conn.on('error', () => handleClose(conn));
}

function handleClose(conn) {
  for (const [id, c] of conns) {
    if (c === conn) {
      conns.delete(id);
      const player = findPlayer(id);
      if (player) player.connected = false;
      checkAllLocked();
      broadcast();
    }
  }
}

function handleMessage(conn, msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.t === 'join') return handleJoin(conn, msg);

  const playerId = [...conns].find(([, c]) => c === conn)?.[0];
  if (!playerId) return;
  if (msg.t === 'place') handlePlace(playerId, msg.index, msg);
  if (msg.t === 'guess') handleGuess(playerId, msg.year, msg);
}

function handleJoin(conn, { name, token }) {
  name = String(name || '').trim().slice(0, 20) || 'Player';
  token = String(token || '');

  let player =
    state.players.find((p) => token && p.token === token) ||
    state.players.find((p) => !p.connected && p.name.toLowerCase() === name.toLowerCase());

  if (!player) {
    if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      conn.send({ t: 'rejected', reason: 'nameTaken', name, lang: getLang() });
      return;
    }
    player = { id: makeId(), token, name, connected: true, timeline: [], score: 0, stars: 0 };
    state.players.push(player);
    if (state.phase === 'playing' && state.mode !== 'guess') dealStartingCard(player);
  }

  const old = conns.get(player.id);
  if (old && old !== conn) old.close();
  player.token = token;
  player.connected = true;
  conns.set(player.id, conn);
  conn.send({ t: 'welcome', playerId: player.id });
  broadcast();
}

function viewFor(playerId) {
  const r = state.round;
  return {
    t: 'state',
    version: APP_VERSION, // phones running older code update themselves (see version.js)
    you: playerId,
    code: state.code,
    lang: getLang(),
    phase: state.phase,
    mode: state.mode,
    target: state.target,
    guessWin: state.guessWin,
    pointsTarget: state.pointsTarget,
    songsTarget: state.songsTarget,
    songsPlayed: state.songsPlayed,
    guessYears: state.years, // the year picker's range in "Guess the year" mode
    // Naming bonus: phones build their artist/title suggestions from the same song lists, filtered the same way.
    nameBonus: state.nameBonus,
    songFilter: state.nameBonus ? { genreIds: state.genreIds, languages: state.songLanguages, years: state.years } : null,
    players: state.players.map(({ id, name, connected, timeline, score, stars }) => ({
      id,
      name,
      connected,
      timeline,
      score: score ?? 0,
      stars: stars ?? 0,
    })),
    round: r && {
      num: r.num,
      activeId: r.activeId,
      revealed: r.revealed,
      // The active player's phone gets the audio clip when the song plays there.
      previewUrl: playsOnPhone() && r.activeId === playerId ? r.preview?.previewUrl ?? null : null,
      // Guessed years stay secret until the reveal: before it, players only see who has locked in.
      placements: state.mode === 'guess' && !r.revealed ? Object.fromEntries(Object.keys(r.placements).map((id) => [id, true])) : r.placements,
      song: r.revealed ? { ...cardOf(r.song), artworkUrl: r.preview?.artworkUrl } : null,
      results: r.revealed ? r.results : null,
    },
    winners: state.winners,
  };
}

function broadcast() {
  for (const [id, conn] of conns) {
    if (conn.open) conn.send(viewFor(id));
  }
  render();
}

// ---------- Game flow ----------

function findPlayer(id) {
  return state.players.find((p) => p.id === id);
}

// Chance of each song language, e.g. { es: 70, en: 30 }. Only used when both are selected.
function languageWeights() {
  return { es: state.spanishShare, en: 100 - state.spanishShare };
}

function nextSong() {
  return drawSong(state.pools, languageWeights());
}

// In "All at once" everyone places the same songs, so everyone also starts from the same card
// (late joiners included). In "Take turns" each player gets their own.
let sharedStartCard = null;

function dealStartingCard(player) {
  if (state.mode === 'together' && sharedStartCard) {
    player.timeline = [sharedStartCard];
    return;
  }
  const song = nextSong();
  if (!song) {
    player.timeline = [];
    return;
  }
  const card = cardOf(song);
  player.timeline = [card];
  if (state.mode === 'together') sharedStartCard = card;
  // Fetch the album cover in the background; the card updates when it arrives.
  findPreview(song)
    .then((preview) => {
      if (preview?.artworkUrl) {
        card.art = preview.artworkUrl;
        broadcast();
      }
    })
    .catch(() => {});
}

function selectedPools() {
  return buildPools(library, state.genreIds, state.songLanguages, state.years);
}

function startGame() {
  if (!state.players.some((p) => p.connected)) return toast(t('host.needPlayer'));
  const pools = selectedPools();
  if (poolsSize(pools) < state.players.length + 1) return toast(t('host.notEnoughSongs'));

  state.pools = pools;
  state.phase = 'playing';
  state.roundCount = 0;
  state.turnIndex = 0;
  state.winners = [];
  state.skipped = [];
  state.round = null;
  state.songsPlayed = 0;
  state.players = state.players.filter((p) => p.connected); // drop people who left in the lobby
  state.players.forEach((p) => {
    p.score = 0;
    p.stars = 0;
  });
  sharedStartCard = null;
  if (state.mode === 'guess') state.players.forEach((p) => (p.timeline = []));
  else state.players.forEach(dealStartingCard);

  upcoming = prepareNext();
  nextRound();
}

// Draws songs until one has a playable preview. Songs without one are listed for the host.
async function prepareNext() {
  let song;
  while ((song = nextSong())) {
    try {
      const preview = await findPreview(song);
      if (preview) {
        new Audio().src = preview.previewUrl; // warm the browser cache
        return { song, preview };
      }
      state.skipped.push(song);
    } catch (err) {
      console.warn('Preview lookup failed', song, err);
      state.skipped.push(song);
    }
    renderSkipped();
  }
  return null;
}

function pickActivePlayer() {
  const n = state.players.length;
  for (let i = 0; i < n; i++) {
    const player = state.players[(state.turnIndex + i) % n];
    if (player.connected) {
      state.turnIndex = (state.turnIndex + i + 1) % n;
      return player.id;
    }
  }
  const fallback = state.players[state.turnIndex % n];
  state.turnIndex = (state.turnIndex + 1) % n;
  return fallback?.id ?? null;
}

let pickingRound = false;

async function nextRound(keepActiveId = null) {
  if (pickingRound) return;
  pickingRound = true;
  clearTimeout(autoRevealTimer);
  stopAutoNext();
  audio.pause();
  state.round = null;
  broadcast();

  const next = await (upcoming || prepareNext());
  pickingRound = false;
  if (state.phase !== 'playing') return;
  if (!next) {
    toast(t('host.outOfSongs'));
    return endGame();
  }

  state.roundCount += 1;
  state.round = {
    num: state.roundCount,
    song: next.song,
    preview: next.preview,
    activeId: state.mode === 'turns' ? keepActiveId || pickActivePlayer() : null,
    placements: {},
    names: {}, // playerId -> { artist, title } typed for the naming bonus
    revealed: false,
    results: {},
  };
  upcoming = prepareNext();

  if (playsOnPhone()) {
    // The active player's phone plays it; the host screen stays quiet.
    audio.removeAttribute('src');
    audio.load();
  } else {
    audio.src = next.preview.previewUrl;
    audio.currentTime = 0;
    audio.play().catch(() => toast(t('host.tapToPlay')));
  }
  broadcast();
}

function playsOnPhone() {
  return state.mode === 'turns' && state.songOn === 'player';
}

function eligiblePlayers() {
  const r = state.round;
  if (!r) return [];
  if (state.mode === 'turns') return state.players.filter((p) => p.id === r.activeId);
  return state.players.filter((p) => p.connected);
}

function handlePlace(playerId, index, msg) {
  const r = state.round;
  if (!r || r.revealed || r.placements[playerId] !== undefined) return;
  if (!eligiblePlayers().some((p) => p.id === playerId)) return;
  const player = findPlayer(playerId);
  if (!Number.isInteger(index) || index < 0 || index > player.timeline.length) return;

  r.placements[playerId] = index;
  keepNames(r, playerId, msg);
  checkAllLocked();
  broadcast();
}

// Stores the artist/title a player typed along with their answer (only when the bonus is on).
function keepNames(r, playerId, msg) {
  if (!state.nameBonus) return;
  const clean = (text) => String(text || '').trim().slice(0, 80);
  const names = { artist: clean(msg.artist), title: clean(msg.title) };
  if (names.artist || names.title) r.names[playerId] = names;
}

// Checks a player's named artist/title. → { artist, title, artistOk, titleOk } or null if they didn't try.
function judgeNames(r, playerId) {
  const named = r.names?.[playerId];
  if (!named) return null;
  return {
    artist: named.artist,
    title: named.title,
    artistOk: !!named.artist && artistMatches(named.artist, r.song.artist),
    titleOk: !!named.title && titleMatches(named.title, r.song.title),
  };
}

function handleGuess(playerId, year, msg) {
  const r = state.round;
  if (state.mode !== 'guess' || !r || r.revealed || r.placements[playerId] !== undefined) return;
  if (!eligiblePlayers().some((p) => p.id === playerId)) return;
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return;

  r.placements[playerId] = year;
  keepNames(r, playerId, msg);
  checkAllLocked();
  broadcast();
}

function checkAllLocked() {
  const r = state.round;
  if (!r || r.revealed) return;
  const eligible = eligiblePlayers();
  const allIn = eligible.length > 0 && eligible.every((p) => r.placements[p.id] !== undefined);
  clearTimeout(autoRevealTimer);
  if (allIn) autoRevealTimer = setTimeout(reveal, AUTO_REVEAL_DELAY_MS);
}

function reveal() {
  const r = state.round;
  if (!r || r.revealed) return;
  clearTimeout(autoRevealTimer);
  r.revealed = true;
  const card = cardOf(r.song, r.preview?.artworkUrl);
  if (state.mode === 'guess') {
    for (const [playerId, guess] of Object.entries(r.placements)) {
      const player = findPlayer(playerId);
      if (!player) continue;
      const named = judgeNames(r, playerId);
      const bonus = named ? (named.artistOk + named.titleOk) * NAME_BONUS_POINTS : 0;
      const points = guessPoints(guess, card.year) + bonus;
      player.score = (player.score ?? 0) + points;
      r.results[playerId] = { guess, diff: Math.abs(guess - card.year), points, bonus, named, correct: guess === card.year };
    }
    state.songsPlayed += 1;
    state.winners = guessWinners(false);
  } else {
    for (const [playerId, index] of Object.entries(r.placements)) {
      const player = findPlayer(playerId);
      if (!player) continue;
      const correct = isCorrectPlacement(player.timeline, index, card.year);
      if (correct) player.timeline = insertCard(player.timeline, card);
      // Each correct name earns a star, whether or not the card was placed right. Stars break ties.
      const named = judgeNames(r, playerId);
      const stars = named ? named.artistOk + named.titleOk : 0;
      player.stars = (player.stars ?? 0) + stars;
      r.results[playerId] = { correct, index, named, stars };
    }
    state.winners = mostStars(state.players.filter((p) => cardsWon(p.timeline) >= state.target)).map((p) => p.id);
  }
  // Only move on by itself when everyone who could play actually placed the song.
  const everyonePlaced = eligiblePlayers().every((p) => r.placements[p.id] !== undefined);
  if (state.autoNext && everyonePlaced) startAutoNext();
  broadcast();
}

// Winners in "Guess the year" mode. `final` is true when the game is ending anyway
// (host pressed End game, or the songs ran out): then the best score wins.
function guessWinners(final) {
  const topOf = (players) => {
    const best = Math.max(0, ...players.map((p) => p.score ?? 0));
    return best > 0 ? players.filter((p) => (p.score ?? 0) === best).map((p) => p.id) : [];
  };
  if (state.guessWin === 'points') {
    // Several players can pass the target on the same song: the highest score among them wins.
    const reached = state.players.filter((p) => (p.score ?? 0) >= state.pointsTarget);
    if (reached.length) return topOf(reached);
    return final ? topOf(state.players) : [];
  }
  return final || state.songsPlayed >= state.songsTarget ? topOf(state.players) : [];
}

// Among tied players, the ones with the most stars.
function mostStars(players) {
  const best = Math.max(0, ...players.map((p) => p.stars ?? 0));
  return players.filter((p) => (p.stars ?? 0) === best);
}

function goToNext() {
  stopAutoNext();
  if (state.winners.length) endGame();
  else nextRound();
}

function startAutoNext() {
  stopAutoNext();
  autoNextAt = Date.now() + state.autoNextSeconds * 1000;
  autoNextTimer = setInterval(() => {
    if (Date.now() >= autoNextAt) goToNext();
    else renderNextButton();
  }, 250);
}

function stopAutoNext() {
  clearInterval(autoNextTimer);
  autoNextTimer = null;
}

function renderNextButton() {
  const label = t(state.winners.length ? 'host.showWinner' : 'host.next');
  const left = Math.ceil((autoNextAt - Date.now()) / 1000);
  $('#next-song').textContent = autoNextTimer && left > 0 ? `${label} (${left})` : label;
}

function skipSong() {
  // In turn mode the same player gets another song instead of losing their turn.
  const keep = state.round && !state.round.revealed && state.mode === 'turns' ? state.round.activeId : null;
  nextRound(keep);
}

function endGame() {
  clearTimeout(autoRevealTimer);
  stopAutoNext();
  audio.pause();
  state.phase = 'ended';
  const best = Math.max(0, ...state.players.map((p) => cardsWon(p.timeline)));
  if (!state.winners.length && state.mode === 'guess') state.winners = guessWinners(true);
  else if (!state.winners.length) state.winners = mostStars(state.players.filter((p) => cardsWon(p.timeline) === best && best > 0)).map((p) => p.id);
  broadcast();
}

function backToLobby() {
  stopAutoNext();
  state.phase = 'lobby';
  state.round = null;
  state.winners = [];
  state.players = state.players.filter((p) => p.connected);
  state.players.forEach((p) => {
    p.timeline = [];
    p.score = 0;
    p.stars = 0;
  });
  state.songsPlayed = 0;
  broadcast();
}

// ---------- Controls ----------

function setupLobbyControls() {
  $('#copy-link').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl());
      toast(t('host.copied'));
    } catch {
      $('#invite-link').select();
    }
  });

  $('#mode-options').addEventListener('change', (e) => {
    if (e.target.name !== 'mode') return;
    state.mode = e.target.value;
    saveSettings();
    broadcast();
  });

  $('#genre-options').addEventListener('change', (e) => {
    if (e.target.name !== 'genre') return;
    state.genreIds = [...document.querySelectorAll('input[name="genre"]:checked')].map((el) => el.value);
    saveSettings();
    render();
  });

  const setGenres = (ids) => {
    state.genreIds = ids;
    saveSettings();
    render();
  };
  $('#genres-all').addEventListener('click', () => setGenres(library.map((g) => g.id)));
  $('#genres-none').addEventListener('click', () => setGenres([]));

  $('#song-lang-options').addEventListener('change', (e) => {
    if (e.target.name !== 'song-lang') return;
    state.songLanguages = [...document.querySelectorAll('input[name="song-lang"]:checked')].map((el) => el.value);
    saveSettings();
    render();
  });

  // The slider's value is the English share, so dragging toward the English flag means more English.
  const slider = $('#mix-slider');
  slider.addEventListener('input', () => {
    state.spanishShare = 100 - Number(slider.value);
    renderMix();
  });
  slider.addEventListener('change', saveSettings);

  // Year range: the two handles can meet but not cross.
  const from = $('#year-from');
  const to = $('#year-to');
  from.addEventListener('input', () => {
    state.years = [Math.min(Number(from.value), state.years[1]), state.years[1]];
    from.value = state.years[0];
    renderLobby();
  });
  to.addEventListener('input', () => {
    state.years = [state.years[0], Math.max(Number(to.value), state.years[0])];
    to.value = state.years[1];
    renderLobby();
  });
  from.addEventListener('change', saveSettings);
  to.addEventListener('change', saveSettings);

  document.querySelectorAll('[data-target-step]').forEach((btn) =>
    btn.addEventListener('click', () => {
      state.target = Math.min(50, Math.max(2, state.target + Number(btn.dataset.targetStep)));
      saveSettings();
      broadcast();
    })
  );

  $('#song-on-options').addEventListener('change', (e) => {
    if (e.target.name !== 'song-on') return;
    state.songOn = e.target.value;
    saveSettings();
    broadcast();
  });

  $('#guess-win-options').addEventListener('change', (e) => {
    if (e.target.name !== 'guess-win') return;
    state.guessWin = e.target.value;
    saveSettings();
    broadcast();
  });
  document.querySelectorAll('[data-guess-step]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const step = Number(btn.dataset.guessStep);
      if (state.guessWin === 'points') state.pointsTarget = Math.min(500, Math.max(10, state.pointsTarget + step * 10));
      else state.songsTarget = Math.min(50, Math.max(3, state.songsTarget + step));
      saveSettings();
      broadcast();
    })
  );

  $('#name-bonus').addEventListener('change', (e) => {
    state.nameBonus = e.target.checked;
    saveSettings();
    broadcast();
  });

  $('#auto-next').addEventListener('change', (e) => {
    state.autoNext = e.target.checked;
    saveSettings();
    renderLobby();
  });
  document.querySelectorAll('[data-auto-next-step]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const i = AUTO_NEXT_STEPS.indexOf(state.autoNextSeconds) + Number(btn.dataset.autoNextStep);
      state.autoNextSeconds = AUTO_NEXT_STEPS[Math.min(AUTO_NEXT_STEPS.length - 1, Math.max(0, i))];
      saveSettings();
      renderLobby();
    })
  );

  $('#start-game').addEventListener('click', startGame);
  $('#back-to-lobby').addEventListener('click', backToLobby);
}

function setupGameControls() {
  $('#play-toggle').addEventListener('click', () => {
    if (!audio.getAttribute('src')) return;
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  });
  $('#replay').addEventListener('click', () => {
    audio.currentTime = 0;
    audio.play().catch(() => {});
  });
  audio.addEventListener('play', renderAudio);
  audio.addEventListener('pause', renderAudio);
  audio.addEventListener('ended', renderAudio);
  audio.addEventListener('timeupdate', () => {
    const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
    $('#progress-bar').style.width = `${pct}%`;
  });

  $('#reveal-now').addEventListener('click', reveal);
  $('#skip-song').addEventListener('click', skipSong);
  $('#next-song').addEventListener('click', goToNext);
  // Two clicks to end, so a stray tap doesn't stop the game.
  let endArmedTimer = null;
  $('#end-game').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    if (btn.dataset.armed) {
      clearTimeout(endArmedTimer);
      delete btn.dataset.armed;
      btn.textContent = t('host.endGame');
      return endGame();
    }
    btn.dataset.armed = '1';
    btn.textContent = t('host.endConfirm');
    endArmedTimer = setTimeout(() => {
      delete btn.dataset.armed;
      btn.textContent = t('host.endGame');
    }, 3000);
  });
}

// ---------- Rendering ----------

function setStatus(html) {
  $('#round-status').innerHTML = html;
}

function render() {
  if (!state.code) return;
  $('#topbar-info').innerHTML = `${escapeHtml(t('common.room'))} <strong>${state.code}</strong>`;
  if (state.phase === 'lobby') renderLobby();
  else if (state.phase === 'playing') renderGame();
  else renderEnded();
}

function renderLobby() {
  show('lobby');
  const players = state.players.filter((p) => p.connected);
  $('#player-count').textContent = players.length ? `(${players.length})` : '';
  $('#lobby-players').innerHTML = players.length
    ? players.map((p) => `<li>${escapeHtml(p.name)}</li>`).join('')
    : `<li class="muted">${escapeHtml(t('host.waitingPlayers'))}</li>`;

  $('#mode-options').innerHTML = MODES.map(
    (id) => `<label class="option">
        <input type="radio" name="mode" value="${id}" ${state.mode === id ? 'checked' : ''}>
        <span><strong>${escapeHtml(t(`mode.${id}`))}</strong><small>${escapeHtml(t(`mode.${id}.blurb`))}</small></span>
      </label>`
  ).join('');

  // Genre counts follow the selected song languages.
  $('#genre-options').innerHTML = library
    .map((g) => {
      const count = g.songs.filter((s) => state.songLanguages.includes(s.language) && inYears(s.year)).length;
      return `<label class="option">
        <input type="checkbox" name="genre" value="${escapeHtml(g.id)}" ${state.genreIds.includes(g.id) ? 'checked' : ''}>
        <span><strong>${escapeHtml(g.name)}</strong><small>${g.error ? escapeHtml(g.error) : escapeHtml(t('common.songsCount', { n: count }))}</small></span>
      </label>`;
    })
    .join('');

  // Song language boxes, each with how many songs it has in the selected genres.
  const allSelectedGenres = buildPools(library, state.genreIds, SONG_LANGUAGES, state.years);
  $('#song-lang-options').innerHTML = SONG_LANGUAGES.map(
    (lang) => `<label class="option">
        <input type="checkbox" name="song-lang" value="${lang}" ${state.songLanguages.includes(lang) ? 'checked' : ''}>
        <span class="flag-inline">${flagSvg(lang)}</span>
        <span><strong>${escapeHtml(t(`songLang.${lang}`))}</strong><small>${escapeHtml(t('common.songsCount', { n: allSelectedGenres[lang].length }))}</small></span>
      </label>`
  ).join('');

  renderMix();
  renderYears();

  const pools = selectedPools();
  const total = poolsSize(pools);
  $('#genre-total').textContent =
    pools.es && pools.en
      ? t('host.songsSelectedSplit', { n: total, es: pools.es.length, en: pools.en.length })
      : t('host.songsSelected', { n: total });
  $('#target-value').textContent = state.target;
  $('#song-on').hidden = state.mode !== 'turns';
  $('#song-on-options').innerHTML = ['host', 'player']
    .map(
      (id) => `<label class="option">
        <input type="radio" name="song-on" value="${id}" ${state.songOn === id ? 'checked' : ''}>
        <span><strong>${escapeHtml(t(`songOn.${id}`))}</strong><small>${escapeHtml(t(`songOn.${id}.blurb`))}</small></span>
      </label>`
    )
    .join('');

  const guessing = state.mode === 'guess';
  $('#win-cards').hidden = guessing;
  $('#win-guess').hidden = !guessing;
  $('#guess-win-options').innerHTML = ['points', 'songs']
    .map(
      (id) => `<label class="option">
        <input type="radio" name="guess-win" value="${id}" ${state.guessWin === id ? 'checked' : ''}>
        <span><strong>${escapeHtml(t(`guessWin.${id}`))}</strong><small>${escapeHtml(t(`guessWin.${id}.blurb`))}</small></span>
      </label>`
    )
    .join('');
  $('#guess-target-value').textContent = state.guessWin === 'points' ? state.pointsTarget : state.songsTarget;
  $('#guess-target-unit').textContent = t(state.guessWin === 'points' ? 'host.pointsUnit' : 'host.songsUnit');
  $('#name-bonus').checked = state.nameBonus;
  $('#auto-next').checked = state.autoNext;
  $('#auto-next-delay').hidden = !state.autoNext;
  $('#auto-next-value').textContent = state.autoNextSeconds;
  document.querySelector('[data-auto-next-step="-1"]').disabled = state.autoNextSeconds === AUTO_NEXT_STEPS[0];
  document.querySelector('[data-auto-next-step="1"]').disabled = state.autoNextSeconds === AUTO_NEXT_STEPS.at(-1);
  $('#start-game').disabled = !players.length || total < 2;
}

function inYears(year) {
  return year >= state.years[0] && year <= state.years[1];
}

function renderYears() {
  const [min, max] = libraryYears;
  const from = $('#year-from');
  const to = $('#year-to');
  for (const input of [from, to]) {
    input.min = min;
    input.max = max;
  }
  if (document.activeElement !== from) from.value = state.years[0];
  if (document.activeElement !== to) to.value = state.years[1];
  // When both handles meet at the right end, keep "from" on top so it can still be dragged back.
  from.style.zIndex = state.years[0] >= max - (max - min) * 0.1 ? 2 : 1;
  const pct = (y) => `${((y - min) / (max - min || 1)) * 100}%`;
  const track = $('#year-range');
  track.style.setProperty('--lo', pct(state.years[0]));
  track.style.setProperty('--hi', pct(state.years[1]));
  $('#years-from').textContent = state.years[0];
  $('#years-to').textContent = state.years[1];
  $('#years-min').textContent = min;
  $('#years-max').textContent = max;
  renderHistogram(min, max);
}

// One bar per year, lined up with the slider handles above it. Heights count the songs in the
// ticked genres and languages (all years); bars outside the chosen range are dimmed.
function renderHistogram(min, max) {
  const counts = new Map();
  for (const song of Object.values(buildPools(library, state.genreIds, state.songLanguages)).flat()) {
    counts.set(song.year, (counts.get(song.year) ?? 0) + 1);
  }
  const most = Math.max(1, ...counts.values());
  const span = Math.max(1, max - min);
  const bars = [];
  for (let year = min; year <= max; year++) {
    const n = counts.get(year) ?? 0;
    if (!n) continue;
    const out = year < state.years[0] || year > state.years[1];
    bars.push(
      `<span class="${out ? 'out' : ''}" title="${year}: ${escapeHtml(t('common.songsCount', { n }))}" ` +
        `style="--at:${(year - min) / span};--h:${n / most}"></span>`
    );
  }
  const el = $('#year-histogram');
  el.style.setProperty('--slots', span + 1);
  el.innerHTML = bars.join('');
}

function renderMix() {
  const both = state.songLanguages.includes('es') && state.songLanguages.includes('en');
  $('#mix').hidden = !both;
  const slider = $('#mix-slider');
  if (document.activeElement !== slider) slider.value = 100 - state.spanishShare;
  slider.style.setProperty('--fill', `${100 - state.spanishShare}%`);
  $('#mix-value').textContent = t('host.mixValue', { es: state.spanishShare, en: 100 - state.spanishShare });
}

function renderAudio() {
  $('#play-icon').textContent = audio.paused ? '▶' : '❚❚';
  $('#play-toggle').classList.toggle('spinning', !audio.paused);
}

function renderGame() {
  show('game');
  const r = state.round;
  const active = r && findPlayer(r.activeId);

  if (!r) {
    setStatus(escapeHtml(t('host.picking')));
  } else if (state.mode === 'guess' && state.guessWin === 'songs') {
    const n = state.songsPlayed + (r.revealed ? 0 : 1);
    setStatus(escapeHtml(t('host.songOf', { n, total: state.songsTarget })));
  } else if (r.revealed) {
    setStatus(escapeHtml(t('host.round', { n: r.num })));
  } else if (state.mode === 'turns') {
    setStatus(t('host.roundPlacing', { n: r.num, name: escapeHtml(active?.name ?? '?') }));
  } else {
    const eligible = eligiblePlayers();
    const locked = eligible.filter((p) => r.placements[p.id] !== undefined).length;
    setStatus(escapeHtml(t('host.roundLocked', { n: r.num, locked, total: eligible.length })));
  }

  // Reveal panel
  const revealEl = $('#reveal');
  if (r?.revealed) {
    const lines = state.players
      .filter((p) => r.results[p.id])
      .sort((a, b) => (r.results[b.id].points ?? 0) - (r.results[a.id].points ?? 0))
      .map((p) => {
        const res = r.results[p.id];
        if (state.mode === 'guess') {
          const text = t('host.guessResult', { name: p.name, guess: res.guess, off: offText(res.diff), points: res.points });
          return `<li class="${res.points > 0 ? 'good' : 'bad'}">${escapeHtml(text)}${namedHtml(res.named)}</li>`;
        }
        // "Name: Card ✔ Artist ✘ Song ✘" — the name in white, each part green or red.
        const tag = (label, ok) => ` <span class="named ${ok ? 'ok' : 'no'}">${escapeHtml(label)} ${ok ? '✔' : '✘'}</span>`;
        const names = state.nameBonus
          ? tag(t('host.artistTag'), res.named?.artistOk) + tag(t('host.songTag'), res.named?.titleOk)
          : '';
        return `<li class="summary-line"><span class="who">${escapeHtml(p.name)}:</span>${tag(t('host.cardTag'), res.correct)}${names}</li>`;
      });
    revealEl.innerHTML = `
      ${r.preview?.artworkUrl ? `<img class="art" src="${escapeHtml(r.preview.artworkUrl)}" alt="">` : ''}
      <div>
        <div class="reveal-year">${r.song.year}</div>
        <div class="reveal-title">${escapeHtml(r.song.title)}</div>
        <div class="reveal-artist">${escapeHtml(r.song.artist)}</div>
      </div>`;
    $('#round-results').innerHTML =
      lines.join('') || `<li class="muted">${escapeHtml(t(state.mode === 'guess' ? 'host.nobodyGuessed' : 'host.nobodyPlaced'))}</li>`;
    revealEl.hidden = false;
  } else {
    revealEl.hidden = true;
  }
  $('#round-summary').hidden = revealEl.hidden;

  // When the song plays on the active player's phone, the host's record just says where it's playing.
  const note = $('#deck-note');
  note.hidden = !(r && playsOnPhone() && active);
  if (!note.hidden) note.textContent = t('host.playingOnPhone', { name: active.name });
  $('#play-toggle').disabled = !note.hidden;

  $('#reveal-now').hidden = !r || r.revealed;
  $('#skip-song').hidden = !r || r.revealed;
  $('#next-song').hidden = !r?.revealed;
  renderNextButton();
  if (!$('#end-game').dataset.armed) $('#end-game').textContent = t('host.endGame');

  // In turn mode, show the active player's timeline so the whole room can follow along.
  const spotlight = $('#spotlight');
  if (r && state.mode === 'turns' && active) {
    const placed = r.placements[active.id];
    const res = r.results[active.id];
    spotlight.innerHTML = `<h3>${escapeHtml(t('common.timelineOf', { name: active.name }))}</h3>${timelineHtml(active.timeline, {
      markIndex: r.revealed ? null : placed ?? null,
      highlight: r.revealed && res?.correct ? cardOf(r.song) : null,
    })}`;
  } else {
    spotlight.innerHTML = '';
  }

  renderScoreboard($('#scoreboard'));
  renderAudio();
  renderSkipped();
}

function renderScoreboard(listEl) {
  const r = state.round;
  const guessing = state.mode === 'guess';
  const scoreOf = (p) => (guessing ? p.score ?? 0 : cardsWon(p.timeline));
  const goal = guessing ? (state.guessWin === 'points' ? state.pointsTarget : null) : state.target;
  const sorted = state.players.slice().sort((a, b) => scoreOf(b) - scoreOf(a));
  listEl.innerHTML = sorted
    .map((p) => {
      const lockedIn = r && !r.revealed && r.placements[p.id] !== undefined;
      const isActive = r && state.mode === 'turns' && r.activeId === p.id;
      const winner = state.winners.includes(p.id);
      return `<li class="${p.connected ? '' : 'offline'} ${isActive ? 'active' : ''}">
        <span class="name">${winner ? '🏆 ' : ''}${escapeHtml(p.name)}${p.connected ? '' : ` <small>${escapeHtml(t('common.offline'))}</small>`}</span>
        <span class="tags">${lockedIn ? `<span class="tag">${escapeHtml(t('common.lockedIn'))}</span>` : ''}${p.stars ? `<span class="stars" title="${escapeHtml(t('common.stars'))}">${DISC_ICON}${p.stars}</span>` : ''}</span>
        <span class="score">${scoreOf(p)}${goal ? `<small>/${goal}</small>` : ''}</span>
        <span class="years">${p.timeline.map((c) => `<span data-decade="${decadeOf(c.year)}">${c.year}</span>`).join('')}</span>
      </li>`;
    })
    .join('');
}

function renderSkipped() {
  $('#skipped-wrap').hidden = !state.skipped.length;
  $('#skipped').innerHTML = state.skipped.map((s) => `<li>${s.year} · ${escapeHtml(s.artist)} – ${escapeHtml(s.title)}</li>`).join('');
}

function renderEnded() {
  show('ended');
  const names = state.players.filter((p) => state.winners.includes(p.id)).map((p) => p.name);
  $('#winner-title').textContent = names.length
    ? `🏆 ${t(names.length > 1 ? 'common.winPlural' : 'common.wins', { names: names.join(t('common.and')) })}`
    : t('common.gameOver');
  renderScoreboard($('#final-standings'));
}

init();
