import type { RawCaptureEvent } from './net-tap';

export interface UpgradeReadyAlert {
  newSlots: string[];
  readySlots: string[];
  totalReady: number;
  gold: number;
  title: string;
  body: string;
}

interface TrackCost {
  gold: number;
  materials: Record<string, number>;
}

interface TrackState {
  key: string;
  label: string;
  cost: TrackCost | null;
  serverReady: boolean | null;
}

const FORGE_OPTIONS_RE = /\/api\/forge\/options(\?|$)/i;
const FORGE_MUTATION_RE = /\/api\/forge\//i;
const COMBAT_TICK_RE = /\/api\/combat\/tick(\?|$)/i;

const DEFAULT_COOLDOWN_MS = 60_000;

function asRecord(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function asFiniteNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function formatSlotLabel(rawKey: string): string {
  return rawKey
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function parseMaterialMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw) return out;

  if (Array.isArray(raw)) {
    for (const item of raw) {
      const rec = asRecord(item);
      if (!rec) continue;
      const slug = String(rec.slug ?? rec.material_slug ?? rec.id ?? rec.name ?? '').trim();
      if (!slug) continue;
      const qty =
        asFiniteNumber(rec.quantity) ??
        asFiniteNumber(rec.qty) ??
        asFiniteNumber(rec.count) ??
        asFiniteNumber(rec.amount) ??
        asFiniteNumber(rec.required) ??
        asFiniteNumber(rec.owned);
      if (qty !== null && qty >= 0) {
        out[slug] = (out[slug] ?? 0) + qty;
      }
    }
    return out;
  }

  const rec = asRecord(raw);
  if (rec) {
    for (const [k, v] of Object.entries(rec)) {
      const qty = asFiniteNumber(v);
      if (qty !== null && qty >= 0) {
        out[k] = qty;
      }
    }
  }
  return out;
}

function extractTrackCost(track: Record<string, unknown>): TrackCost | null {
  const candidate =
    asRecord(track.next_upgrade) ??
    asRecord(track.next_level) ??
    asRecord(track.upgrade_cost) ??
    asRecord(track.cost) ??
    track;

  const gold =
    asFiniteNumber(candidate.gold_cost) ??
    asFiniteNumber(candidate.gold) ??
    asFiniteNumber(candidate.cost_gold);

  const rawMats =
    candidate.materials ??
    candidate.material_costs ??
    candidate.required_materials ??
    candidate.ingredients;
  const materials = parseMaterialMap(rawMats);

  if (gold === null && Object.keys(materials).length === 0) {
    return null;
  }

  return {
    gold: gold ?? 0,
    materials,
  };
}

function extractTracks(payload: Record<string, unknown>): TrackState[] {
  const rawTracks = payload.tracks ?? payload.slots ?? payload.equipment_tracks;
  const out: TrackState[] = [];

  if (Array.isArray(rawTracks)) {
    for (const entry of rawTracks) {
      const rec = asRecord(entry);
      if (!rec) continue;
      const key = String(rec.track ?? rec.slot ?? rec.key ?? rec.id ?? '').trim();
      if (!key) continue;
      const label = String(rec.name ?? rec.label ?? formatSlotLabel(key));
      out.push({
        key,
        label,
        cost: extractTrackCost(rec),
        serverReady: typeof rec.upgrade_ready === 'boolean' ? rec.upgrade_ready : null,
      });
    }
    return out;
  }

  const recMap = asRecord(rawTracks);
  if (recMap) {
    for (const [key, value] of Object.entries(recMap)) {
      const rec = asRecord(value);
      if (!rec) continue;
      const label = String(rec.name ?? rec.label ?? formatSlotLabel(key));
      out.push({
        key,
        label,
        cost: extractTrackCost(rec),
        serverReady: typeof rec.upgrade_ready === 'boolean' ? rec.upgrade_ready : null,
      });
    }
  }

  return out;
}

export class UpgradePingTracker {
  private seeded = false;
  private gold = 0;
  private materials: Record<string, number> = {};
  private tracks = new Map<string, TrackState>();
  private readySet = new Set<string>();
  private lastPingAt = new Map<string, number>();
  private readonly cooldownMs: number;

  onReady?: (alert: UpgradeReadyAlert) => void;

  constructor(cooldownMs = DEFAULT_COOLDOWN_MS) {
    this.cooldownMs = cooldownMs;
  }

  ingest(event: RawCaptureEvent): UpgradeReadyAlert | null {
    if (event.kind === 'ws_in') return null;
    const payload = asRecord(event.data);
    if (!payload) return null;

    if (FORGE_OPTIONS_RE.test(event.src)) {
      return this.seedFromForge(payload, false);
    }

    if (FORGE_MUTATION_RE.test(event.src) && (event.method === 'POST' || event.method === 'PUT')) {
      if ('tracks' in payload || 'player_gold' in payload || 'player_materials' in payload) {
        return this.seedFromForge(payload, false);
      }
      return null;
    }

    if (COMBAT_TICK_RE.test(event.src)) {
      return this.applyCombatTick(payload, event.t);
    }

    return null;
  }

  private seedFromForge(payload: Record<string, unknown>, allowAlert: boolean): UpgradeReadyAlert | null {
    const g = asFiniteNumber(payload.player_gold) ?? asFiniteNumber(payload.gold);
    if (g !== null) this.gold = g;

    if ('player_materials' in payload) {
      this.materials = parseMaterialMap(payload.player_materials);
    } else if ('materials' in payload && !Array.isArray(payload.materials)) {
      this.materials = parseMaterialMap(payload.materials);
    }

    const parsedTracks = extractTracks(payload);
    if (parsedTracks.length > 0) {
      this.tracks.clear();
      for (const t of parsedTracks) {
        this.tracks.set(t.key, t);
      }
      this.seeded = true;
    }

    const currentReady = this.computeReadySlots();
    if (!allowAlert) {
      this.readySet = currentReady;
      return null;
    }
    return this.diffAndNotify(currentReady, Date.now());
  }

  private applyCombatTick(payload: Record<string, unknown>, now: number): UpgradeReadyAlert | null {
    if (!this.seeded) return null;

    let changed = false;
    const attacks = Array.isArray(payload.attacks) ? payload.attacks : [];

    for (const attack of attacks) {
      const aRec = asRecord(attack);
      const rw = asRecord(aRec?.rewards);
      if (!rw) continue;

      const userGold = asFiniteNumber(rw.userGold);
      if (userGold !== null) {
        if (userGold !== this.gold) {
          this.gold = userGold;
          changed = true;
        }
      } else {
        const goldDelta = asFiniteNumber(rw.gold) ?? asFiniteNumber(rw.gold_earned);
        if (goldDelta !== null && goldDelta > 0) {
          this.gold += goldDelta;
          changed = true;
        }
      }

      const credited = asRecord(rw.materials_credited);
      if (credited && Object.keys(credited).length > 0) {
        for (const [slug, qty] of Object.entries(credited)) {
          const n = asFiniteNumber(qty);
          if (n !== null && n > 0) {
            this.materials[slug] = (this.materials[slug] ?? 0) + n;
            changed = true;
          }
        }
      } else if (Array.isArray(rw.materialsDropped)) {
        for (const drop of rw.materialsDropped) {
          const dRec = asRecord(drop);
          if (!dRec) continue;
          const slug = String(dRec.slug ?? dRec.id ?? '').trim();
          const qty = asFiniteNumber(dRec.quantity) ?? asFiniteNumber(dRec.qty);
          if (slug && qty !== null && qty > 0) {
            this.materials[slug] = (this.materials[slug] ?? 0) + qty;
            changed = true;
          }
        }
      }
    }

    if (!changed) return null;
    const currentReady = this.computeReadySlots();
    return this.diffAndNotify(currentReady, now);
  }

  private isTrackAffordable(track: TrackState): boolean {
    if (track.cost) {
      if (this.gold < track.cost.gold) return false;
      for (const [slug, needed] of Object.entries(track.cost.materials)) {
        if ((this.materials[slug] ?? 0) < needed) return false;
      }
      return true;
    }
    return track.serverReady === true;
  }

  private computeReadySlots(): Set<string> {
    const out = new Set<string>();
    for (const [key, track] of this.tracks.entries()) {
      if (this.isTrackAffordable(track)) {
        out.add(key);
      }
    }
    return out;
  }

  private diffAndNotify(currentReady: Set<string>, now: number): UpgradeReadyAlert | null {
    const newlyReady: string[] = [];
    for (const key of currentReady) {
      if (!this.readySet.has(key)) {
        const last = this.lastPingAt.get(key) ?? -Infinity;
        if (now - last >= this.cooldownMs) {
          newlyReady.push(key);
          this.lastPingAt.set(key, now);
        }
      }
    }

    this.readySet = currentReady;
    if (newlyReady.length === 0) return null;

    const newLabels = newlyReady.map((k) => this.tracks.get(k)?.label ?? formatSlotLabel(k));
    const allLabels = [...currentReady].map((k) => this.tracks.get(k)?.label ?? formatSlotLabel(k));

    const alert: UpgradeReadyAlert = {
      newSlots: newlyReady,
      readySlots: [...currentReady],
      totalReady: currentReady.size,
      gold: this.gold,
      title:
        newLabels.length === 1
          ? `Upgrade ready: ${newLabels[0]}`
          : `${newLabels.length} new upgrades ready`,
      body:
        allLabels.length === 1
          ? `${allLabels[0]} can now be upgraded.`
          : `${allLabels.length} slots ready: ${allLabels.slice(0, 4).join(', ')}${allLabels.length > 4 ? '…' : ''}`,
    };

    this.onReady?.(alert);
    return alert;
  }

  getState() {
    return {
      seeded: this.seeded,
      gold: this.gold,
      trackedSlots: this.tracks.size,
      readySlots: [...this.readySet],
      materialCount: Object.keys(this.materials).length,
    };
  }

  reset(): void {
    this.seeded = false;
    this.gold = 0;
    this.materials = {};
    this.tracks.clear();
    this.readySet.clear();
    this.lastPingAt.clear();
  }
}
