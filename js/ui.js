// Small DOM helpers shared by the host and player screens.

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

export function cardHtml(card, extraClass = '') {
  return `<div class="card ${extraClass}">
    <div class="card-year">${escapeHtml(card.year)}</div>
    <div class="card-title">${escapeHtml(card.title)}</div>
    <div class="card-artist">${escapeHtml(card.artist)}</div>
  </div>`;
}

export function mysteryCardHtml(extraClass = '') {
  return `<div class="card card-mystery ${extraClass}">
    <div class="card-year">?</div>
    <div class="card-title">Mystery song</div>
  </div>`;
}

// Read-only timeline. Optionally shows a mystery card at slot `markIndex`.
export function timelineHtml(timeline, { markIndex = null, markHtml = mysteryCardHtml('card-placed'), highlight = null } = {}) {
  const parts = [];
  for (let i = 0; i <= timeline.length; i++) {
    if (i === markIndex) parts.push(markHtml);
    if (i < timeline.length) {
      const card = timeline[i];
      const isNew = highlight && card.year === highlight.year && card.title === highlight.title && card.artist === highlight.artist;
      parts.push(cardHtml(card, isNew ? 'card-new' : ''));
    }
  }
  return `<div class="timeline">${parts.join('')}</div>`;
}

export function slotLabel(timeline, index) {
  const before = timeline[index - 1];
  const after = timeline[index];
  if (!before && !after) return 'Place it here';
  if (!before) return `Before ${after.year}`;
  if (!after) return `After ${before.year}`;
  if (before.year === after.year) return `Also ${before.year}`;
  return `Between ${before.year} and ${after.year}`;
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
