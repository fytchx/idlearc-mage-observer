export type PillSeverity = 'healthy' | 'amber' | 'pink' | 'red';

const SEVERITY_COLORS: Record<PillSeverity, string> = {
  healthy: '#8b5cf6',
  amber: '#f59e0b',
  pink: '#d946ef',
  red: '#ef4444',
};

const POS_KEY = 'idlearc_mo_pill_pos_v1';

export interface PillHandle {
  el: HTMLButtonElement;
  setSeverity(sev: PillSeverity): void;
  setLabel(text: string): void;
}

export function createPill(shadow: ShadowRoot, onTap: () => void): PillHandle {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'mo-pill';
  el.setAttribute('aria-label', 'Open IdleArc Mage Observer');
  el.innerHTML = `<span class="mo-pill-lbl">M</span><span class="mo-pill-dot"></span>`;

  let left = Math.max(8, window.innerWidth - 52);
  let top = Math.max(80, Math.round(window.innerHeight * 0.28));

  try {
    const saved = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
    if (saved && typeof saved.left === 'number' && typeof saved.top === 'number') {
      left = Math.min(Math.max(6, saved.left), Math.max(6, window.innerWidth - 48));
      top = Math.min(Math.max(6, saved.top), Math.max(6, window.innerHeight - 48));
    }
  } catch {
    // Use default position.
  }

  const applyPos = () => {
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  };
  applyPos();

  let startX = 0;
  let startY = 0;
  let origLeft = left;
  let origTop = top;
  let dragging = false;
  let moved = false;

  el.addEventListener('pointerdown', (ev) => {
    dragging = true;
    moved = false;
    startX = ev.clientX;
    startY = ev.clientY;
    origLeft = left;
    origTop = top;
    try {
      el.setPointerCapture(ev.pointerId);
    } catch {
      // Ignore capture issues.
    }
  });

  el.addEventListener('pointermove', (ev) => {
    if (!dragging) return;
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
    if (!moved) return;
    left = Math.min(Math.max(6, origLeft + dx), Math.max(6, window.innerWidth - 48));
    top = Math.min(Math.max(6, origTop + dy), Math.max(6, window.innerHeight - 48));
    applyPos();
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    if (moved) {
      try {
        localStorage.setItem(POS_KEY, JSON.stringify({ left, top }));
      } catch {
        // Ignore quota errors.
      }
    } else {
      onTap();
    }
  };

  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);

  shadow.appendChild(el);

  const lbl = el.querySelector('.mo-pill-lbl') as HTMLSpanElement;

  return {
    el,
    setSeverity(sev: PillSeverity) {
      el.style.setProperty('--pill-color', SEVERITY_COLORS[sev]);
    },
    setLabel(text: string) {
      lbl.textContent = text;
    },
  };
}
