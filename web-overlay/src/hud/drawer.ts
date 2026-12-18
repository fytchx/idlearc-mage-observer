import type { DiscoveryAdapter } from '../adapters/discovery-adapter';
import type { SemanticsSnapshot } from '../semantics-reader';

export type DrawerTab = 'radar' | 'combat' | 'lab' | 'wiki' | 'tools';

export interface DrawerCallbacks {
  getPaused(): boolean;
  onTogglePause(): void;
  onReadLabels(): SemanticsSnapshot;
  onToggleKeepScreenOn(enabled: boolean): void;
  onExportDiscovery(): void;
  onExportBackup(): void;
  onHealthCheck(): void;
  onOpenExternal(url: string): void;
  onDetach(): void;
  getRawCount(): Promise<number>;
  getHealthStatus(): string;
}

export interface DrawerHandle {
  el: HTMLDivElement;
  isOpen(): boolean;
  toggle(open?: boolean): void;
  render(): void;
}

const EXTERNAL_LINKS = [
  { label: 'Arcana Lite', url: 'https://fytchx.github.io/Arcana-lite/' },
  { label: 'Skill Planner', url: 'https://idlearc.com/planners/class-skills' },
  { label: 'Star Map', url: 'https://idlearc.com/planners/star-map' },
  { label: 'S3 Patch Notes', url: 'https://idlearc.com/patch-notes/season-3' },
];

export function createDrawer(
  shadow: ShadowRoot,
  discovery: DiscoveryAdapter,
  cb: DrawerCallbacks
): DrawerHandle {
  let activeTab: DrawerTab = 'tools';
  let open = false;
  let keepScreenOn = false;
  let lastLabels: SemanticsSnapshot | null = null;
  let rawCount = 0;

  const el = document.createElement('div');
  el.className = 'mo-drawer';
  el.hidden = true;

  el.innerHTML = `
    <div class="mo-head">
      <div>
        <div class="mo-title">Mage Observer · M1 Discovery</div>
        <div class="mo-sub" id="mo-status">Read-only · passive tap active</div>
      </div>
      <button type="button" class="mo-close" id="mo-close-btn">Close</button>
    </div>
    <div class="mo-tabs">
      <button type="button" class="mo-tab" data-tab="radar">Radar</button>
      <button type="button" class="mo-tab" data-tab="combat">Combat</button>
      <button type="button" class="mo-tab" data-tab="lab">Lab</button>
      <button type="button" class="mo-tab" data-tab="wiki">Wiki</button>
      <button type="button" class="mo-tab active" data-tab="tools">Tools</button>
    </div>
    <div class="mo-body" id="mo-body"></div>
  `;

  shadow.appendChild(el);

  const statusEl = el.querySelector('#mo-status') as HTMLDivElement;
  const bodyEl = el.querySelector('#mo-body') as HTMLDivElement;
  const closeBtn = el.querySelector('#mo-close-btn') as HTMLButtonElement;
  const tabBtns = [...el.querySelectorAll('.mo-tab')] as HTMLButtonElement[];

  closeBtn.addEventListener('click', () => toggle(false));
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab as DrawerTab;
      tabBtns.forEach((b) => b.classList.toggle('active', b === btn));
      render();
    });
  });

  function esc(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function render() {
    if (!open) return;
    const paused = cb.getPaused();
    const summaries = discovery.getSummaries();
    statusEl.textContent = paused
      ? 'PAUSED · no events recorded'
      : `LIVE · ${discovery.totalEvents} events · ${summaries.length} endpoints`;

    cb.getRawCount()
      .then((c) => {
        rawCount = c;
      })
      .catch(() => {});

    if (activeTab === 'radar') {
      bodyEl.innerHTML = `
        <div class="mo-card">
          <h4>Milestone 1 Status</h4>
          <div class="mo-row"><span>Mode</span><span class="mo-badge">Discovery (Passive)</span></div>
          <div class="mo-row"><span>Total Events</span><strong>${discovery.totalEvents}</strong></div>
          <div class="mo-row"><span>Unique Endpoints</span><strong>${summaries.length}</strong></div>
          <div class="mo-row"><span>Raw Ring Buffer</span><strong>${rawCount} / 400</strong></div>
        </div>
        <div class="mo-note">Live AD vs. Harmony crossover, cap bars, and ranked suggestions unlock in M2–M4 once real Season 3 endpoints are captured and documented.</div>
      `;
    } else if (activeTab === 'combat') {
      const top = summaries.slice(0, 12);
      bodyEl.innerHTML = `
        <div class="mo-card">
          <h4>Captured Endpoints (${summaries.length})</h4>
          <div class="mo-list">
            ${
              top.length
                ? top
                    .map(
                      (s) => `
                  <div class="mo-item">
                    <div class="mo-row">
                      <span class="mo-badge">${esc(s.kind)}</span>
                      <strong>${s.count}× · ${s.totalBytes}B</strong>
                    </div>
                    <div class="mo-mono">${esc(s.endpoint)}</div>
                    <div class="mo-note">${esc(s.payloadTypes.join(', '))}${
                      s.topKeys.length ? ' · keys: ' + esc(s.topKeys.slice(0, 6).join(', ')) : ''
                    }</div>
                  </div>`
                    )
                    .join('')
                : '<div class="mo-note">Play normally for a minute to capture live fetch/XHR/WebSocket endpoints.</div>'
            }
          </div>
        </div>
      `;
    } else if (activeTab === 'lab') {
      bodyEl.innerHTML = `
        <div class="mo-card">
          <h4>A/B Experiment Lab</h4>
          <div class="mo-note">Unlocks in M4 once real Season 3 combat events are decoded in s3-live-adapter.ts.</div>
        </div>
        <div class="mo-card">
          <h4>Open S3 Verification Probes</h4>
          <div class="mo-row"><span>Pet vs Player DPS ratio</span><span class="mo-badge">Pending</span></div>
          <div class="mo-row"><span>Combustion {b} cap (10% vs 15%)</span><span class="mo-badge">Pending</span></div>
          <div class="mo-row"><span>Wildfire limit: 10 scope</span><span class="mo-badge">Pending</span></div>
          <div class="mo-row"><span>Cold Blood / Heavy Hand math</span><span class="mo-badge">Pending</span></div>
        </div>
      `;
    } else if (activeTab === 'wiki') {
      bodyEl.innerHTML = `
        <div class="mo-card">
          <h4>On-Demand Semantics Snapshot</h4>
          ${
            lastLabels
              ? `<div class="mo-note">Captured ${lastLabels.count} unique labels (hostFound=${lastLabels.hostFound})</div>
                 <div class="mo-list" style="margin-top:6px;">${lastLabels.labels
                   .slice(0, 20)
                   .map((l) => `<div class="mo-item mo-mono">${esc(l)}</div>`)
                   .join('')}</div>`
              : '<div class="mo-note">Tap "Read Screen Labels" in the Tools tab to inspect Flutter accessibility labels on demand.</div>'
          }
        </div>
      `;
    } else {
      bodyEl.innerHTML = `
        <div class="mo-card">
          <h4>Controls</h4>
          <div class="mo-btn-grid">
            <button type="button" class="mo-btn ${paused ? 'ok' : 'warn'}" id="mo-pause-btn">${
              paused ? 'Resume' : 'Pause'
            }</button>
            <button type="button" class="mo-btn" id="mo-labels-btn">Read Labels</button>
            <button type="button" class="mo-btn ${keepScreenOn ? 'ok' : ''}" id="mo-wake-btn">Screen On: ${
              keepScreenOn ? 'ON' : 'OFF'
            }</button>
            <button type="button" class="mo-btn" id="mo-health-btn">Health Check</button>
          </div>
        </div>
        <div class="mo-card">
          <h4>Exports (Redacted JSON)</h4>
          <div class="mo-btn-grid">
            <button type="button" class="mo-btn ok" id="mo-exp-disc">Export Discovery</button>
            <button type="button" class="mo-btn" id="mo-exp-db">Backup Full DB</button>
          </div>
          <div class="mo-note" style="margin-top:6px;">Bridge: ${esc(cb.getHealthStatus())}</div>
        </div>
        <div class="mo-card">
          <h4>Quick Links (External Browser)</h4>
          <div class="mo-btn-grid">
            ${EXTERNAL_LINKS.map(
              (l) => `<button type="button" class="mo-btn mo-ext" data-url="${esc(l.url)}">${esc(l.label)}</button>`
            ).join('')}
          </div>
        </div>
        <button type="button" class="mo-btn danger" id="mo-detach-btn">Detach Observer (Kill Switch)</button>
      `;

      bodyEl.querySelector('#mo-pause-btn')?.addEventListener('click', () => {
        cb.onTogglePause();
        render();
      });
      bodyEl.querySelector('#mo-labels-btn')?.addEventListener('click', () => {
        lastLabels = cb.onReadLabels();
        activeTab = 'wiki';
        tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.tab === 'wiki'));
        render();
      });
      bodyEl.querySelector('#mo-wake-btn')?.addEventListener('click', () => {
        keepScreenOn = !keepScreenOn;
        cb.onToggleKeepScreenOn(keepScreenOn);
        render();
      });
      bodyEl.querySelector('#mo-health-btn')?.addEventListener('click', () => {
        cb.onHealthCheck();
        render();
      });
      bodyEl.querySelector('#mo-exp-disc')?.addEventListener('click', () => cb.onExportDiscovery());
      bodyEl.querySelector('#mo-exp-db')?.addEventListener('click', () => cb.onExportBackup());
      bodyEl.querySelector('#mo-detach-btn')?.addEventListener('click', () => cb.onDetach());
      bodyEl.querySelectorAll('.mo-ext').forEach((btn) => {
        btn.addEventListener('click', () => {
          const url = (btn as HTMLButtonElement).dataset.url;
          if (url) cb.onOpenExternal(url);
        });
      });
    }
  }

  function toggle(force?: boolean) {
    open = force !== undefined ? force : !open;
    el.hidden = !open;
    if (open) render();
  }

  return {
    el,
    isOpen: () => open,
    toggle,
    render,
  };
}
