export type RawEventKind = 'fetch' | 'xhr' | 'ws_in' | 'ws_out' | 'semantics' | 'storage';

export interface RawTelemetryEvent {
  t: number;
  kind: RawEventKind;
  src: string;
  method?: string;
  status?: number;
  contentType?: string;
  payloadType: 'json' | 'text' | 'binary' | 'empty';
  bytes: number;
  data: unknown;
}

export interface NormalizedEvent {
  type:
    | 'COMBAT_HIT'
    | 'MOB_KILL'
    | 'PLAYER_DEATH'
    | 'STATS_SNAPSHOT'
    | 'SKILL_TREE_STATE'
    | 'STAR_MAP_STATE'
    | 'GEAR_INSPECT'
    | 'PET_STATE'
    | 'TRINKET_STATE'
    | 'LOOT_DROP'
    | 'ZONE_CHANGE';
  t: number;
  payload: Record<string, unknown>;
}

export interface SchemaAdapter {
  readonly id: string;
  ingest(event: RawTelemetryEvent): NormalizedEvent[];
  reset(): void;
}
