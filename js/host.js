// Host ("room master") screen. This browser holds the official game state, plays the audio,
// and sends each player a view of the game over a peer-to-peer connection.

import { loadLibrary } from './library.js';
import { findPreview } from './preview.js';
import { MODES, buildDeck, isCorrectPlacement, insertCard, cardOf, makeRoomCode, makeId } from './game.js';
import { openHostPeer, keepScreenAwake } from './net.js';
import { $, escapeHtml, show, timelineHtml, toast } from './ui.js';

/* global qrcode */

const SETTINGS_KEY = 'needledrop.hostSettings.v1';
const AUTO_REVEAL_DELAY_MS = 1200;

const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  } catch {
    return {};
  }
})();

const state = {
  code: null,
  phase: 'lobby', // lobby | playing | ended
  mode: MODES[saved.mode] ? saved.mode : 'turns',
  target: saved.target || 10,
  genreIds: saved.genreIds || null, // null = all genres
  players: [], // { id, token, name, connected, timeline }
  deck: [],
  round: null, // { num, song, preview, activeId, placements, revealed, results }
  roundCount: 0,
  turnIndex: 0,
  skipped: [],
  winners: [],
};

let library = [];
let peer = null;
const conns = new Map(); // playerId -> DataConnection
let upcoming = null; // Promise<{ song, preview } | null> for the next round
let autoRevealTimer = null;

const audio = $('#audio');

// ---------- Setup ----------

async function init() {
  try {
    $('#loading-text').textContent = 'Loading songs…';
    library = await loadLibrary();
    if (!state.genreIds) state.genreIds = library.map((g) => g.id);
    state.genreIds = state.genreIds.filter((id) => library.some((g) => g.id === id));

    $('#loading-text').textContent = 'Opening room…';
    peer = await openRoom();
    peer.on('connection', handleConnection);
    keepScreenAwake();

    setupLobbyControls();
    setupGameControls();
    renderInvite();
    render();
  } catch (err) {
    console.error(err);
    $('#error-text').textContent = err.message || String(err.type || err);
    show('error');
  }
}

async function openRoom() {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeRoomCode();
    try {
      const p = await openHostPeer(code);
      state.code = code;
      return p;
    } catch (err) {
      if (!err.taken) throw new Error('Could not reach the connection service. Check your internet connection.');
    }
  }
  throw new Error('Could not find a free room code. Try again.');
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ mode: state.mode, target: state.target, genreIds: state.genreIds }));
}

function inviteUrl() {
  const base = location.href.replace(/[^/]*([?#].*)?$/, '');
  return `${base}play.html?room=${state.code}`;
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
    warning.textContent =
      "This page is open as \"localhost\", so phones can't use this link. Open the host page with this computer's network address instead (see README).";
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
  if (msg.t === 'place') handlePlace(playerId, msg.index);
}

function handleJoin(conn, { name, token }) {
  name = String(name || '').trim().slice(0, 20) || 'Player';
  token = String(token || '');

  let player =
    state.players.find((p) => token && p.token === token) ||
    state.players.find((p) => !p.connected && p.name.toLowerCase() === name.toLowerCase());

  if (!player) {
    if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      conn.send({ t: 'rejected', reason: `The name "${name}" is already taken. Pick another one.` });
      return;
    }
    player = { id: makeId(), token, name, connected: true, timeline: [] };
    state.players.push(player);
    if (state.phase === 'playing') dealStartingCard(player);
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
    you: playerId,
    code: state.code,
    phase: state.phase,
    mode: state.mode,
    target: state.target,
    players: state.players.map(({ id, name, connected, timeline }) => ({ id, name, connected, timeline })),
    round: r && {
      num: r.num,
      activeId: r.activeId,
      revealed: r.revealed,
      placements: r.placements,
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

function dealStartingCard(player) {
  const song = state.deck.pop();
  player.timeline = song ? [cardOf(song)] : [];
}

function startGame() {
  if (!state.players.length) return toast('Wait for at least one player to join.');
  const deck = buildDeck(library, state.genreIds);
  if (deck.length < state.players.length + 1) return toast('Not enough songs in the selected genres.');

  state.deck = deck;
  state.phase = 'playing';
  state.roundCount = 0;
  state.turnIndex = 0;
  state.winners = [];
  state.skipped = [];
  state.round = null;
  state.players = state.players.filter((p) => p.connected); // drop people who left in the lobby
  state.players.forEach(dealStartingCard);

  upcoming = prepareNext();
  nextRound();
}

// Draws songs until one has a playable preview. Songs without one are listed for the host.
async function prepareNext() {
  while (state.deck.length) {
    const song = state.deck.pop();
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
  audio.pause();
  state.round = null;
  broadcast();

  const next = await (upcoming || prepareNext());
  pickingRound = false;
  if (state.phase !== 'playing') return;
  if (!next) {
    toast('Out of songs!');
    return endGame();
  }

  state.roundCount += 1;
  state.round = {
    num: state.roundCount,
    song: next.song,
    preview: next.preview,
    activeId: state.mode === 'turns' ? keepActiveId || pickActivePlayer() : null,
    placements: {},
    revealed: false,
    results: {},
  };
  upcoming = prepareNext();

  audio.src = next.preview.previewUrl;
  audio.currentTime = 0;
  audio.play().catch(() => toast('Tap the record to start the music.'));
  broadcast();
}

function eligiblePlayers() {
  const r = state.round;
  if (!r) return [];
  if (state.mode === 'turns') return state.players.filter((p) => p.id === r.activeId);
  return state.players.filter((p) => p.connected);
}

function handlePlace(playerId, index) {
  const r = state.round;
  if (!r || r.revealed || r.placements[playerId] !== undefined) return;
  if (!eligiblePlayers().some((p) => p.id === playerId)) return;
  const player = findPlayer(playerId);
  if (!Number.isInteger(index) || index < 0 || index > player.timeline.length) return;

  r.placements[playerId] = index;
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
  const card = cardOf(r.song);
  for (const [playerId, index] of Object.entries(r.placements)) {
    const player = findPlayer(playerId);
    if (!player) continue;
    const correct = isCorrectPlacement(player.timeline, index, card.year);
    if (correct) player.timeline = insertCard(player.timeline, card);
    r.results[playerId] = { correct, index };
  }
  state.winners = state.players.filter((p) => p.timeline.length >= state.target).map((p) => p.id);
  broadcast();
}

function skipSong() {
  // In turn mode the same player gets another song instead of losing their turn.
  const keep = state.round && !state.round.revealed && state.mode === 'turns' ? state.round.activeId : null;
  nextRound(keep);
}

function endGame() {
  clearTimeout(autoRevealTimer);
  audio.pause();
  state.phase = 'ended';
  const best = Math.max(0, ...state.players.map((p) => p.timeline.length));
  if (!state.winners.length) state.winners = state.players.filter((p) => p.timeline.length === best && best > 0).map((p) => p.id);
  broadcast();
}

function backToLobby() {
  state.phase = 'lobby';
  state.round = null;
  state.winners = [];
  state.players = state.players.filter((p) => p.connected);
  state.players.forEach((p) => (p.timeline = []));
  broadcast();
}

// ---------- Controls ----------

function setupLobbyControls() {
  $('#copy-link').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl());
      toast('Invite link copied');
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

  document.querySelectorAll('[data-target-step]').forEach((btn) =>
    btn.addEventListener('click', () => {
      state.target = Math.min(50, Math.max(2, state.target + Number(btn.dataset.targetStep)));
      saveSettings();
      broadcast();
    })
  );

  $('#start-game').addEventListener('click', startGame);
  $('#back-to-lobby').addEventListener('click', backToLobby);
}

function setupGameControls() {
  $('#play-toggle').addEventListener('click', () => {
    if (!audio.src) return;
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
  $('#next-song').addEventListener('click', () => (state.winners.length ? endGame() : nextRound()));
  // Two clicks to end, so a stray tap doesn't stop the game.
  let endArmedTimer = null;
  $('#end-game').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    if (btn.dataset.armed) {
      clearTimeout(endArmedTimer);
      delete btn.dataset.armed;
      btn.textContent = 'End game';
      return endGame();
    }
    btn.dataset.armed = '1';
    btn.textContent = 'Click again to end';
    endArmedTimer = setTimeout(() => {
      delete btn.dataset.armed;
      btn.textContent = 'End game';
    }, 3000);
  });
}

// ---------- Rendering ----------

function setStatus(html) {
  $('#round-status').innerHTML = html;
}

function render() {
  if (!state.code) return;
  $('#topbar-info').innerHTML = `Room <strong>${state.code}</strong>`;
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
    : '<li class="muted">Waiting for players to join…</li>';

  $('#mode-options').innerHTML = Object.values(MODES)
    .map(
      (m) => `<label class="option">
        <input type="radio" name="mode" value="${m.id}" ${state.mode === m.id ? 'checked' : ''}>
        <span><strong>${m.name}</strong><small>${m.blurb}</small></span>
      </label>`
    )
    .join('');

  $('#genre-options').innerHTML = library
    .map(
      (g) => `<label class="option">
        <input type="checkbox" name="genre" value="${escapeHtml(g.id)}" ${state.genreIds.includes(g.id) ? 'checked' : ''}>
        <span><strong>${escapeHtml(g.name)}</strong><small>${g.error ? escapeHtml(g.error) : `${g.songs.length} songs`}</small></span>
      </label>`
    )
    .join('');

  const total = buildDeck(library, state.genreIds).length;
  $('#genre-total').textContent = `${total} songs selected`;
  $('#target-value').textContent = state.target;
  $('#start-game').disabled = !players.length || total < 2;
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
    setStatus('Picking a song…');
  } else if (r.revealed) {
    setStatus(`Round ${r.num}`);
  } else if (state.mode === 'turns') {
    setStatus(`Round ${r.num} · <strong>${escapeHtml(active?.name ?? '?')}</strong> is placing the song`);
  } else {
    const eligible = eligiblePlayers();
    const locked = eligible.filter((p) => r.placements[p.id] !== undefined).length;
    setStatus(`Round ${r.num} · ${locked} of ${eligible.length} locked in`);
  }

  // Reveal panel
  const revealEl = $('#reveal');
  if (r?.revealed) {
    const lines = state.players
      .filter((p) => r.results[p.id])
      .map((p) => {
        const res = r.results[p.id];
        return `<li class="${res.correct ? 'good' : 'bad'}">${escapeHtml(p.name)}: ${res.correct ? 'correct, keeps the card' : 'wrong, card discarded'}</li>`;
      });
    revealEl.innerHTML = `
      ${r.preview?.artworkUrl ? `<img class="art" src="${escapeHtml(r.preview.artworkUrl)}" alt="">` : ''}
      <div>
        <div class="reveal-year">${r.song.year}</div>
        <div class="reveal-title">${escapeHtml(r.song.title)}</div>
        <div class="reveal-artist">${escapeHtml(r.song.artist)}</div>
        <ul class="results">${lines.join('') || '<li class="muted">Nobody placed this one.</li>'}</ul>
      </div>`;
    revealEl.hidden = false;
  } else {
    revealEl.hidden = true;
  }

  $('#reveal-now').hidden = !r || r.revealed;
  $('#skip-song').hidden = !r || r.revealed;
  $('#next-song').hidden = !r?.revealed;
  $('#next-song').textContent = state.winners.length ? 'Show the winner' : 'Next song';

  // In turn mode, show the active player's timeline so the whole room can follow along.
  const spotlight = $('#spotlight');
  if (r && state.mode === 'turns' && active) {
    const placed = r.placements[active.id];
    const res = r.results[active.id];
    spotlight.innerHTML = `<h3>${escapeHtml(active.name)}'s timeline</h3>${timelineHtml(active.timeline, {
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
  const sorted = state.players.slice().sort((a, b) => b.timeline.length - a.timeline.length);
  listEl.innerHTML = sorted
    .map((p) => {
      const lockedIn = r && !r.revealed && r.placements[p.id] !== undefined;
      const isActive = r && state.mode === 'turns' && r.activeId === p.id;
      const winner = state.winners.includes(p.id);
      return `<li class="${p.connected ? '' : 'offline'} ${isActive ? 'active' : ''}">
        <span class="name">${winner ? '🏆 ' : ''}${escapeHtml(p.name)}${p.connected ? '' : ' <small>(offline)</small>'}</span>
        <span class="tags">${lockedIn ? '<span class="tag">locked in</span>' : ''}</span>
        <span class="score">${p.timeline.length}<small>/${state.target}</small></span>
        <span class="years">${p.timeline.map((c) => `<span>${c.year}</span>`).join('')}</span>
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
  $('#winner-title').textContent = names.length ? `🏆 ${names.join(' & ')} ${names.length > 1 ? 'win' : 'wins'}!` : 'Game over';
  renderScoreboard($('#final-standings'));
}

init();
