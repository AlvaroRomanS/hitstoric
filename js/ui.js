// Small DOM helpers shared by the host and player screens.

import { t } from './i18n.js';

// " Artist ✔  Song ✘" for a player who tried to name the song (the naming bonus).
export function namedHtml(named) {
  if (!named) return '';
  const part = (label, typed, ok) => (typed ? ` <span class="named ${ok ? 'ok' : 'no'}">${escapeHtml(label)} ${ok ? '✔' : '✘'}</span>` : '');
  return part(t('player.artist'), named.artist, named.artistOk) + part(t('player.songTitle'), named.title, named.titleOk);
}

// The vinyl record earned for each correct name (the naming bonus).
export const DISC_ICON = '<img class="disc-icon" src="img/vinyl-icon.svg" alt="">';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const $ = (selector, root = document) => root.querySelector(selector);

export function show(viewId) {
  document.querySelectorAll('[data-view]').forEach((el) => {
    el.hidden = el.dataset.view !== viewId;
  });
}

// Each decade gets its own card colour (see .card[data-decade] in style.css).
export function decadeOf(year) {
  const decade = Math.floor(Number(year) / 10) * 10;
  if (!decade || decade < 1960) return 'old';
  return String(Math.min(decade, 2020));
}

// Album cover for a card: a small version of the iTunes artwork, or a plain record while it loads.
function coverHtml(art) {
  if (!art) return '<div class="card-art card-art-empty" aria-hidden="true"></div>';
  const small = String(art).replace('600x600bb', '200x200bb');
  return `<img class="card-art" src="${escapeHtml(small)}" alt="" loading="lazy">`;
}

export function cardHtml(card, extraClass = '') {
  return `<div class="card ${extraClass}" data-decade="${decadeOf(card.year)}">
    ${coverHtml(card.art)}
    <div class="card-text">
      <div class="card-year">${escapeHtml(card.year)}</div>
      <div class="card-title">${escapeHtml(card.title)}</div>
      <div class="card-artist">${escapeHtml(card.artist)}</div>
    </div>
  </div>`;
}

export function mysteryCardHtml(extraClass = '') {
  return `<div class="card card-mystery ${extraClass}">
    <div class="card-art card-year">?</div>
    <div class="card-text"><div class="card-title">${escapeHtml(t('song.mystery'))}</div></div>
  </div>`;
}

// Read-only timeline. Optionally shows a mystery card at slot `markIndex`.
// `others: true` draws another player's timeline, in one plain colour so it isn't mistaken for your own.
export function timelineHtml(timeline, { markIndex = null, markHtml = null, highlight = null, others = false } = {}) {
  markHtml ??= mysteryCardHtml('card-placed');
  const parts = [];
  for (let i = 0; i <= timeline.length; i++) {
    if (i === markIndex) parts.push(markHtml);
    if (i < timeline.length) {
      const card = timeline[i];
      const isNew = highlight && card.year === highlight.year && card.title === highlight.title && card.artist === highlight.artist;
      parts.push(cardHtml(card, isNew ? 'card-new' : ''));
    }
  }
  return `<div class="timeline${others ? ' others' : ''}">${parts.join('')}</div>`;
}

export function slotLabel(timeline, index) {
  const before = timeline[index - 1];
  const after = timeline[index];
  if (!before && !after) return t('slot.only');
  if (!before) return t('slot.before', { year: after.year });
  if (!after) return t('slot.after', { year: before.year });
  if (before.year === after.year) return t('slot.same', { year: before.year });
  return t('slot.between', { a: before.year, b: after.year });
}

export function toast(message, ms = 2500) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add('visible');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('visible'), ms);
}
