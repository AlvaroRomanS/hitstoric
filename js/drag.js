// Lets a player drag the mystery card up and down their timeline. The other cards slide out of
// the way (a "FLIP" animation: measure, move in the DOM, then animate from the old position).
// The card can also be moved with its ▲▼ buttons or the arrow keys.

const EASE = 'transform .26s cubic-bezier(.2, .8, .3, 1)';
const EDGE = 90; // px from the top/bottom of the screen where dragging scrolls the page

export function setupDragTimeline(container, mystery, { onMove }) {
  const cards = () => [...container.children].filter((el) => el !== mystery && el.classList.contains('card'));
  const indexNow = () => [...container.children].indexOf(mystery);
  // Where an element sits on screen ignoring any animation transform (offsetTop ignores transforms).
  const layoutTop = (el) => (el.offsetParent ?? document.body).getBoundingClientRect().top + el.offsetTop;
  const mid = (el) => layoutTop(el) + el.offsetHeight / 2;

  function flip(mutate, els) {
    const before = new Map(els.map((el) => [el, el.getBoundingClientRect().top]));
    mutate();
    for (const el of els) {
      el.style.transition = 'none';
      el.style.transform = '';
    }
    for (const el of els) {
      const dy = before.get(el) - el.getBoundingClientRect().top;
      if (dy) el.style.transform = `translateY(${dy}px)`;
    }
    void container.offsetHeight; // commit the "old position" before animating to the new one
    for (const el of els) {
      el.style.transition = EASE;
      el.style.transform = '';
    }
  }

  function moveTo(index, { withMystery = false } = {}) {
    const list = cards();
    index = Math.max(0, Math.min(list.length, index));
    if (index === indexNow()) return;
    flip(() => {
      if (index >= list.length) container.appendChild(mystery);
      else container.insertBefore(mystery, list[index]);
    }, withMystery ? [...list, mystery] : list);
    onMove(index);
  }

  // ---- Dragging ----
  let drag = null;

  function tick() {
    if (!drag) return;
    const bottomEdge = innerHeight - EDGE - 70; // leave room for the "Lock in" bar
    if (drag.y < EDGE) window.scrollBy(0, -Math.ceil((EDGE - drag.y) / 5));
    else if (drag.y > bottomEdge) window.scrollBy(0, Math.ceil((drag.y - bottomEdge) / 5));

    const box = container.getBoundingClientRect();
    const h = mystery.offsetHeight;
    const top = Math.max(box.top - h * 0.4, Math.min(box.bottom - h * 0.6, drag.y - drag.grab));
    const centre = top + h / 2;

    const list = cards();
    const from = indexNow();
    let to = from;
    while (to > 0 && centre < mid(list[to - 1])) to--;
    while (to < list.length && centre > mid(list[to])) to++;
    if (to !== from) moveTo(to);

    mystery.style.transform = `translateY(${top - layoutTop(mystery)}px)`;
    drag.raf = requestAnimationFrame(tick);
  }

  mystery.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button')) return;
    e.preventDefault();
    try {
      mystery.setPointerCapture(e.pointerId); // keep getting moves even if the finger leaves the card
    } catch {
      /* pointer already gone */
    }
    drag = { id: e.pointerId, y: e.clientY, grab: e.clientY - mystery.getBoundingClientRect().top, raf: 0 };
    mystery.classList.add('dragging');
    mystery.style.transition = 'none';
    tick();
  });
  mystery.addEventListener('pointermove', (e) => {
    if (drag && e.pointerId === drag.id) drag.y = e.clientY;
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    cancelAnimationFrame(drag.raf);
    drag = null;
    mystery.classList.remove('dragging');
    mystery.style.transition = EASE;
    mystery.style.transform = '';
  };
  mystery.addEventListener('pointerup', end);
  mystery.addEventListener('pointercancel', end);

  // ---- Buttons and keyboard ----
  mystery.addEventListener('click', (e) => {
    const button = e.target.closest('[data-nudge]');
    if (!button) return;
    moveTo(indexNow() + Number(button.dataset.nudge), { withMystery: true });
    mystery.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  mystery.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    moveTo(indexNow() + (e.key === 'ArrowUp' ? -1 : 1), { withMystery: true });
  });

  return { isDragging: () => drag !== null };
}
