import { esc, $ } from '../utils/dom.js';
import { benchLabel, avatarImg, byId, safeUrl } from '../utils/students.js';
import { setState } from '../state.js';

let hideTimer;
const tip = () => $('#tooltip');

export function showTooltip(id, anchor) {
  const s = byId(id); if (!s) return;
  clearTimeout(hideTimer);
  const el = tip();
  const linkedinUrl = safeUrl(s.linkedin);
  el.innerHTML = `
    <h4>${esc(s.name.toUpperCase())} • Roll ${esc(s.roll)}</h4>
    <button class="tip-photo" data-act="memory" data-id="${s.id}" aria-label="Open profile of ${esc(s.name)}">${avatarImg(s)}</button>
    <p class="tip-label">Quote:</p>
    <p class="tip-quote">"${esc(s.quote)}"</p>
    <div class="tip-tags"><span>Project: ${esc(s.project)}</span><span class="copper">Bench: ${esc(benchLabel(s.bench).replace('Bench', 'Station'))}</span></div>
    <div class="tip-links">
      <button data-act="memory" data-id="${s.id}">[View Full Memory]</button>
      ${linkedinUrl ? `<a href="${esc(linkedinUrl)}" target="_blank" rel="noopener noreferrer">[Linkedin]</a>` : ''}
      <button data-act="note" data-id="${s.id}">[Leave Note]</button>
    </div>`;
  el.hidden = false;
  const r = anchor.getBoundingClientRect();
  const w = el.offsetWidth, h = el.offsetHeight;
  let left = r.right + 12;
  if (left + w > innerWidth - 12) left = Math.max(12, r.left - w - 12);
  const top = Math.min(Math.max(12, r.top + r.height / 2 - h / 2), innerHeight - h - 12);
  el.style.left = `${left}px`; el.style.top = `${top}px`;
}

export const scheduleHide = () => { hideTimer = setTimeout(hideTooltip, 160); };
export const hideTooltip = () => { clearTimeout(hideTimer); tip().hidden = true; };

export function initTooltip() {
  const el = tip();
  el.addEventListener('mouseenter', () => clearTimeout(hideTimer));
  el.addEventListener('mouseleave', scheduleHide);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const id = Number(b.dataset.id);
    hideTooltip();
    setState(b.dataset.act === 'note' ? { noteId: id } : { modalId: id, gallery: false });
  });
}
