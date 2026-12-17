// Player screen: joins the host's room, shows the player's timeline and lets them place the song.
// The interface language follows the host (from the invite link first, then from the game state).

import { connectToRoom, keepScreenAwake } from './net.js';
import { makeId } from './game.js';
import { $, escapeHtml, show, cardHtml, timelineHtml, slotLabel } from './ui.js';
import { setupDragTimeline } from './drag.js';
import { APP_VERSION, checkForUpdate, updateAndReload, showVersion } from './version.js';
import { t, getLang, setLang, applyTranslations, offText } from './i18n.js';

const NAME_KEY = 'needledrop.name';
const SESSION_KEY = 'needledrop.session';

const params = new URLSearchParams(location.search);
let code = (params.get('room') || '').toUpperCase();
let name = localStorage.getItem(NAME_KEY) || '';
let token = sessionStorage.getItem('needledrop.token');
if (!token) {
  token = makeId();
  sessionStorage.setItem('needledrop.token', token);
}

let conn = null;
let welcomed = false;
let welcomeTimer = null;
let playerId = null;
let view = null;
let wantConnected = false;
let retryTimer = null;
let notFoundCount = 0;

let selected = null; // where the mystery card sits in the player's timeline this round
let moved = false; // has the player moved the mystery card yet this round?
let selectedRound = null;
let guessYear = null; // the year picked in "Guess the year" mode this round
let lockedGuess = null; // the year this player locked in, shown until the reveal

// Audio on this phone, for Take turns games where the host chose "the player whose turn it is".
const phoneAudio = $('#phone-audio');
let phoneAudioRound = null; // the round whose clip is loaded
// A silent clip played on the first tap: phones only allow sound that started from a tap,
// and this "unlocks" the audio player so later songs can start on their own.
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let lastRoundSeen = null;

// ---------- Joining ----------

function init() {
  checkForUpdate();
  showVersion();
  applyTranslations();
  $('#room-input').value = code;
  $('#name-input').value = name;
  $('#join-form').addEventListener('submit', (e) => {
    e.preventDefault();
    code = $('#room-input').value.trim().toUpperCase();
    name = $('#name-input').value.trim();
    if (!code || !name) return;
    localStorage.setItem(NAME_KEY, name);
    history.replaceState(null, '', `?room=${code}&lang=${getLang()}`);
    $('#join-error').hidden = true;
    notFoundCount = 0;
    connect();
  });
  $('#cancel-join').addEventListener('click', () => fail(''));
  $('#lock-in').addEventListener('click', lockIn);
  setupPhoneAudio();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wantConnected && !(conn && conn.open)) connect();
  });

  // Rejoin automatically after a page reload in the same tab.
  const session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
  if (session && session.code === code && session.name) {
    name = session.name;
    connect();
  } else {
    show('join');
    (code ? $('#name-input') : $('#room-input')).focus();
  }
}

async function connect() {
  wantConnected = true;
  clearTimeout(retryTimer);
  if (!view) {
    $('#connecting-text').textContent = t('player.connecting', { code });
    show('connecting');
  }
  setConnectionBadge(false);
  clearTimeout(welcomeTimer);
  welcomed = false;
  if (conn) {
    const old = conn;
    conn = null;
    old.close();
  }

  let c;
  try {
    c = await connectToRoom(code);
  } catch (err) {
    if (err?.notFound) return roomMissing();
    console.warn('Could not connect', err);
    return scheduleRetry();
  }
  if (!wantConnected) return c.close();

  conn = c;
  c.on('data', onMessage);
  c.on('close', () => conn === c && scheduleRetry());
  c.send({ t: 'join', name, token });
  // If nobody answers (for example a room that closed without clearing its marker), treat it as missing.
  welcomeTimer = setTimeout(() => {
    if (conn === c && !welcomed) {
      conn = null;
      c.close();
      roomMissing();
    }
  }, 6000);
}

function roomMissing() {
  notFoundCount += 1;
  if (!view) return fail(t('player.notFound', { code }));
  if (notFoundCount >= 3) return fail(t('player.closed', { code }));
  scheduleRetry();
}

function scheduleRetry() {
  if (!wantConnected) return;
  setConnectionBadge(false);
  clearTimeout(retryTimer);
  retryTimer = setTimeout(connect, 2000);
}

function fail(message) {
  wantConnected = false;
  clearTimeout(retryTimer);
  if (conn) conn.close();
  conn = null;
  view = null;
  sessionStorage.removeItem(SESSION_KEY);
  clearTimeout(welcomeTimer);
  $('#topbar-info').textContent = '';
  $('#join-error').textContent = message;
  $('#join-error').hidden = !message;
  show('join');
}

function setConnectionBadge(connected) {
  const info = $('#topbar-info');
  if (!view) {
    info.textContent = '';
    return;
  }
  const me = view.players.find((p) => p.id === playerId);
  info.innerHTML = connected
    ? `${escapeHtml(me?.name ?? name)} · ${escapeHtml(t('common.room'))} <strong>${escapeHtml(code)}</strong>`
    : `<span class="reconnecting">${escapeHtml(t('player.reconnecting'))}</span>`;
}

function followHostLanguage(lang) {
  if (lang && lang !== getLang()) setLang(lang, { persist: false });
}

function onMessage(msg) {
  if (msg.t === 'welcome') {
    welcomed = true;
    clearTimeout(welcomeTimer);
    playerId = msg.playerId;
    notFoundCount = 0;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code, name }));
    keepScreenAwake();
  } else if (msg.t === 'rejected') {
    followHostLanguage(msg.lang);
    fail(msg.reason === 'nameTaken' ? t('player.nameTaken', { name: msg.name }) : String(msg.reason || ''));
  } else if (msg.t === 'state') {
    // The host runs a newer version: refresh this page's files. The player rejoins on its own after the reload.
    if (msg.version > APP_VERSION) return updateAndReload(msg.version);
    view = msg;
    playerId = msg.you;
    followHostLanguage(msg.lang);
    render();
  }
}

// ---------- Placing ----------

function me() {
  return view?.players.find((p) => p.id === playerId);
}

function canPlace() {
  const r = view?.round;
  if (!r || r.revealed || r.placements[playerId] !== undefined) return false;
  return view.mode === 'together' || view.mode === 'guess' || r.activeId === playerId;
}

function lockIn() {
  if (!canPlace() || !conn?.open) return;
  if (view.mode === 'guess') {
    if (guessYear === null) return;
    lockedGuess = guessYear;
    conn.send({ t: 'guess', year: guessYear });
  } else {
    if (selected === null) return;
    conn.send({ t: 'place', index: selected });
  }
  $('#lock-in').disabled = true;
}

// ---------- Rendering ----------

function render() {
  setConnectionBadge(true);
  renderPhoneAudio();
  if (view.phase === 'lobby') return renderLobby();
  if (view.phase === 'ended') return renderEnded();
  renderGame();
}

// ---------- Song on this phone ----------

function setupPhoneAudio() {
  document.addEventListener(
    'pointerdown',
    () => {
      if (phoneAudioRound !== null) return;
      phoneAudio.src = SILENT_WAV;
      phoneAudio.play().catch(() => {});
    },
    { once: true }
  );
  $('#phone-play').addEventListener('click', () => {
    if (phoneAudioRound === null) return;
    if (phoneAudio.paused) phoneAudio.play().catch(() => {});
    else phoneAudio.pause();
  });
  $('#phone-replay').addEventListener('click', () => {
    if (phoneAudioRound === null) return;
    phoneAudio.currentTime = 0;
    phoneAudio.play().catch(() => {});
  });
  const icon = () => {
    const playing = phoneAudioRound !== null && !phoneAudio.paused;
    $('#phone-play-icon').textContent = playing ? '❚❚' : '▶';
    $('#phone-play').classList.toggle('spinning', playing);
    if (playing) $('#phone-hint').hidden = true;
  };
  phoneAudio.addEventListener('play', icon);
  phoneAudio.addEventListener('pause', icon);
  phoneAudio.addEventListener('ended', icon);
  phoneAudio.addEventListener('timeupdate', () => {
    const pct = phoneAudioRound !== null && phoneAudio.duration ? (phoneAudio.currentTime / phoneAudio.duration) * 100 : 0;
    $('#phone-progress').style.width = `${pct}%`;
  });
}

function renderPhoneAudio() {
  const r = view?.phase === 'playing' ? view.round : null;
  const url = r?.previewUrl;
  $('#phone-deck').hidden = !url;
  if (!url) {
    if (phoneAudioRound !== null) {
      phoneAudio.pause();
      phoneAudioRound = null;
    }
    return;
  }
  if (phoneAudioRound === r.num) return;
  // A new song for this phone: start it, or ask for a tap if the browser blocks sound.
  phoneAudioRound = r.num;
  phoneAudio.src = url;
  phoneAudio.currentTime = 0;
  $('#phone-progress').style.width = '0%';
  $('#phone-hint').hidden = true;
  phoneAudio.play().catch(() => ($('#phone-hint').hidden = false));
}

function renderLobby() {
  show('lobby');
  selected = null;
  const mode = t(`mode.${view.mode}`);
  $('#lobby-mode').textContent =
    view.mode !== 'guess'
      ? t('player.lobbyMode', { mode, n: view.target })
      : view.guessWin === 'points'
        ? t('player.lobbyGuessPoints', { mode, n: view.pointsTarget })
        : t('player.lobbyGuessSongs', { mode, n: view.songsTarget });
  $('#lobby-players').innerHTML = view.players
    .filter((p) => p.connected)
    .map((p) => `<li>${escapeHtml(p.name)}${p.id === playerId ? ` <small>${escapeHtml(t('common.you'))}</small>` : ''}</li>`)
    .join('');
}

function renderGame() {
  show('game');
  const r = view.round;
  const mine = me();
  if (!mine) return;

  if (r && selectedRound !== r.num) {
    selected = null;
    moved = false;
    guessYear = null;
    lockedGuess = null;
    selectedRound = r.num;
  }
  if (r && r.num !== lastRoundSeen) {
    lastRoundSeen = r.num;
    if (canPlace() && navigator.vibrate) navigator.vibrate(150);
  }
  if (view.mode === 'guess') return renderGuessRound();

  const active = r && view.players.find((p) => p.id === r.activeId);
  const activeName = escapeHtml(active?.name ?? '?');
  const watchingOther = r && view.mode === 'turns' && r.activeId !== playerId;
  const placing = canPlace();
  if (placing && selected === null) selected = Math.floor(mine.timeline.length / 2); // start in the middle
  const myPlacement = r?.placements[playerId];
  const banner = $('#banner');
  const board = $('#board');

  // Banner
  banner.className = 'banner';
  if (!r) {
    banner.textContent = t('player.nextSong');
  } else if (r.revealed) {
    const res = r.results[watchingOther ? r.activeId : playerId];
    if (!res) banner.textContent = watchingOther ? t('player.theyDidntPlace', { name: active?.name ?? '?' }) : t('player.youDidntPlace');
    else if (watchingOther) banner.textContent = t(res.correct ? 'player.theyCorrect' : 'player.theyWrong', { name: active?.name ?? '?' });
    else banner.textContent = t(res.correct ? 'player.youCorrect' : 'player.youWrong');
    if (res) banner.classList.add(res.correct ? 'good' : 'bad');
  } else if (watchingOther) {
    banner.innerHTML = t(r.placements[r.activeId] !== undefined ? 'player.theyLocked' : 'player.theyPlacing', { name: activeName });
  } else if (placing) {
    banner.textContent = t(moved ? 'player.happy' : 'player.listen');
    banner.classList.add('turn');
  } else {
    banner.textContent = t('player.waitingReveal');
  }

  renderRevealedSong(r);

  // Timeline
  const boardKey = placing ? `${r.num}|${mine.timeline.length}|${getLang()}` : '';
  if (placing) {
    // Rebuild only when something changed, so a drag in progress isn't interrupted by other players' updates.
    if (board.dataset.key !== boardKey) {
      board.innerHTML = interactiveTimelineHtml(mine.timeline);
      attachDrag(mine.timeline);
    }
  } else if (watchingOther && active) {
    const res = r.results?.[active.id];
    board.innerHTML = `<h3 class="board-title">${escapeHtml(t('common.timelineOf', { name: active.name }))}</h3>${timelineHtml(active.timeline, {
      markIndex: r.revealed ? null : r.placements[active.id] ?? null,
      highlight: r.revealed && res?.correct ? r.song : null,
      others: true,
    })}<h3 class="board-title">${escapeHtml(t('player.yourTimeline'))}</h3>${timelineHtml(mine.timeline)}`;
  } else {
    const res = r?.results?.[playerId];
    board.innerHTML = `<h3 class="board-title">${escapeHtml(t('player.yourTimelineCount', { n: mine.timeline.length, target: view.target }))}</h3>${timelineHtml(mine.timeline, {
      markIndex: r && !r.revealed && myPlacement !== undefined ? myPlacement : null,
      highlight: r?.revealed && res?.correct ? r.song : null,
    })}`;
  }
  board.dataset.key = boardKey;

  $('#lock-bar').hidden = !placing;
  $('#lock-in').disabled = selected === null;

  renderScores($('#scores'));
}

function renderRevealedSong(r) {
  const revealEl = $('#reveal');
  if (r?.revealed && r.song) {
    revealEl.innerHTML = `
      ${r.song.artworkUrl ? `<img class="art" src="${escapeHtml(r.song.artworkUrl)}" alt="">` : ''}
      <div>
        <div class="reveal-year">${r.song.year}</div>
        <div class="reveal-title">${escapeHtml(r.song.title)}</div>
        <div class="reveal-artist">${escapeHtml(r.song.artist)}</div>
      </div>`;
    revealEl.hidden = false;
  } else {
    revealEl.hidden = true;
  }
}

// ---------- Guess the year ----------

function renderGuessRound() {
  const r = view.round;
  const placing = canPlace();
  const [minYear, maxYear] = view.guessYears;
  if (placing && guessYear === null) guessYear = Math.round((minYear + maxYear) / 2);
  const banner = $('#banner');
  const board = $('#board');

  banner.className = 'banner';
  if (!r) {
    banner.textContent = t('player.nextSong');
  } else if (r.revealed) {
    const res = r.results[playerId];
    if (!res) banner.textContent = t('player.youDidntGuess');
    else if (res.diff === 0) banner.textContent = t('player.spotOn', { points: res.points });
    else banner.textContent = t(res.points > 0 ? 'player.offPoints' : 'player.noPoints', { off: offText(res.diff), points: res.points });
    if (res) banner.classList.add(res.points > 0 ? 'good' : 'bad');
  } else if (placing) {
    banner.textContent = t(moved ? 'player.happy' : 'player.guessListen');
    banner.classList.add('turn');
  } else {
    banner.textContent = t('player.waitingReveal');
  }

  renderRevealedSong(r);

  const boardKey = placing ? `guess|${r.num}|${getLang()}` : '';
  if (placing) {
    // Rebuild only for a new round, so the slider isn't reset while it's being dragged.
    if (board.dataset.key !== boardKey) {
      board.innerHTML = yearPickerHtml(minYear, maxYear);
      attachYearPicker(minYear, maxYear);
    }
  } else if (r && !r.revealed && r.placements[playerId] !== undefined) {
    board.innerHTML = lockedGuess === null ? '' : `<div class="guess-picker locked">
        <div class="guess-label">${escapeHtml(t('player.yourGuess'))}</div>
        <div class="guess-year">${lockedGuess}</div>
      </div>`;
  } else if (r?.revealed) {
    const rows = view.players
      .filter((p) => r.results[p.id])
      .sort((a, b) => r.results[b.id].points - r.results[a.id].points)
      .map((p) => {
        const res = r.results[p.id];
        return `<li class="${p.id === playerId ? 'active' : ''}">
          <span class="name">${escapeHtml(p.name)}${p.id === playerId ? ` <small>${escapeHtml(t('common.you'))}</small>` : ''}</span>
          <span class="tags"><span class="guess-chip">${res.guess}</span> <small class="muted">${escapeHtml(offText(res.diff))}</small></span>
          <span class="score">+${res.points}</span>
        </li>`;
      });
    board.innerHTML = rows.length
      ? `<h3 class="board-title">${escapeHtml(t('player.guessesTitle'))}</h3><ul class="scoreboard guesses">${rows.join('')}</ul>`
      : '';
  } else {
    board.innerHTML = '';
  }
  board.dataset.key = boardKey;

  $('#lock-bar').hidden = !placing;
  $('#lock-in').disabled = !placing || guessYear === null;
  renderScores($('#scores'));
}

function yearPickerHtml(minYear, maxYear) {
  return `<h3 class="board-title">${escapeHtml(t('player.guessPrompt'))}</h3>
    <div class="guess-picker">
      <div class="guess-year" id="guess-year" aria-live="polite">${guessYear}</div>
      <input type="range" id="guess-slider" min="${minYear}" max="${maxYear}" step="1" value="${guessYear}" aria-labelledby="guess-year">
      <div class="year-ends"><span>${minYear}</span><span>${maxYear}</span></div>
      <div class="guess-steps">
        <button type="button" class="btn small" data-guess="-10" aria-label="${escapeHtml(t('player.guessDown'))} 10">−10</button>
        <button type="button" class="btn small" data-guess="-1" aria-label="${escapeHtml(t('player.guessDown'))} 1">−1</button>
        <button type="button" class="btn small" data-guess="1" aria-label="${escapeHtml(t('player.guessUp'))} 1">+1</button>
        <button type="button" class="btn small" data-guess="10" aria-label="${escapeHtml(t('player.guessUp'))} 10">+10</button>
      </div>
    </div>`;
}

function attachYearPicker(minYear, maxYear) {
  const slider = $('#guess-slider');
  const set = (year) => {
    guessYear = Math.min(maxYear, Math.max(minYear, year));
    slider.value = guessYear;
    $('#guess-year').textContent = guessYear;
    slider.style.setProperty('--fill', `${((guessYear - minYear) / (maxYear - minYear || 1)) * 100}%`);
    if (!moved) {
      moved = true;
      $('#banner').textContent = t('player.happy');
    }
  };
  slider.addEventListener('input', () => set(Number(slider.value)));
  document.querySelectorAll('[data-guess]').forEach((btn) => btn.addEventListener('click', () => set(guessYear + Number(btn.dataset.guess))));
  slider.style.setProperty('--fill', `${((guessYear - minYear) / (maxYear - minYear || 1)) * 100}%`);
}

function interactiveTimelineHtml(timeline) {
  const mystery = `<div class="card card-mystery drag" id="mystery-card" tabindex="0" aria-label="${escapeHtml(t('song.mystery'))}">
      <div class="mystery-main">
        <div class="card-art card-year">?</div>
        <div class="card-text"><div class="card-title">${escapeHtml(t('song.mystery'))}</div></div>
        <span class="grip" aria-hidden="true">⋮⋮</span>
      </div>
      <div class="nudge">
        <button type="button" id="nudge-up" data-nudge="-1" aria-label="${escapeHtml(t('player.moveEarlier'))}">▲</button>
        <button type="button" id="nudge-down" data-nudge="1" aria-label="${escapeHtml(t('player.moveLater'))}">▼</button>
      </div>
      <div class="slot-where" id="mystery-where" aria-live="polite"></div>
    </div>`;
  const parts = [`<h3 class="board-title">${escapeHtml(t('player.tapGap'))}</h3>`, '<div class="timeline draggable" id="drag-timeline">'];
  timeline.forEach((card, i) => {
    if (i === selected) parts.push(mystery);
    parts.push(cardHtml(card));
  });
  if (selected >= timeline.length) parts.push(mystery);
  parts.push('</div>');
  return parts.join('');
}

function attachDrag(timeline) {
  const update = () => {
    $('#mystery-where').textContent = slotLabel(timeline, selected);
    $('#nudge-up').disabled = selected === 0;
    $('#nudge-down').disabled = selected === timeline.length;
  };
  setupDragTimeline($('#drag-timeline'), $('#mystery-card'), {
    onMove(index) {
      selected = index;
      if (!moved) {
        moved = true;
        $('#banner').textContent = t('player.happy');
      }
      update();
    },
  });
  update();
}

function renderScores(listEl) {
  const r = view.round;
  const guessing = view.mode === 'guess';
  const scoreOf = (p) => (guessing ? p.score ?? 0 : p.timeline.length);
  const goal = guessing ? (view.guessWin === 'points' ? view.pointsTarget : null) : view.target;
  listEl.innerHTML = view.players
    .slice()
    .sort((a, b) => scoreOf(b) - scoreOf(a))
    .map((p) => {
      const winner = view.winners.includes(p.id);
      const locked = r && !r.revealed && r.placements[p.id] !== undefined;
      return `<li class="${p.connected ? '' : 'offline'}">
        <span class="name">${winner ? '🏆 ' : ''}${escapeHtml(p.name)}${p.id === playerId ? ` <small>${escapeHtml(t('common.you'))}</small>` : ''}</span>
        <span class="tags">${locked ? `<span class="tag">${escapeHtml(t('common.lockedIn'))}</span>` : ''}</span>
        <span class="score">${scoreOf(p)}${goal ? `<small>/${goal}</small>` : ''}</span>
      </li>`;
    })
    .join('');
}

function renderEnded() {
  show('ended');
  const names = view.players.filter((p) => view.winners.includes(p.id)).map((p) => p.name);
  const iWon = view.winners.includes(playerId);
  $('#winner-title').textContent = iWon
    ? `🏆 ${t('player.youWin')}`
    : names.length
      ? `🏆 ${t(names.length > 1 ? 'common.winPlural' : 'common.wins', { names: names.join(t('common.and')) })}`
      : t('common.gameOver');
  renderScores($('#final-standings'));
}

init();
