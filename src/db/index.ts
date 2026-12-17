import * as SQLite from 'expo-sqlite';

import type { TrackPoint } from '@/lib/track';

/**
 * All data lives in one SQLite file on the device. No accounts, no cloud.
 * `routes` holds one row per recording (with cached summary numbers so lists
 * are instant) and `points` holds every raw GPS fix.
 */
export type RouteStatus = 'recording' | 'paused' | 'done';

export type RouteRow = {
  id: number;
  name: string | null;
  status: RouteStatus;
  started_at: number;
  ended_at: number | null;
  active_ms: number;
  resumed_at: number | null;
  seg: number;
  profile_name: string | null;
  swath_m: number;
  rate_l_ha: number | null;
  volume_l: number | null;
  distance_m: number;
  covered_m2: number | null;
  applied_m2: number | null;
  enclosed_m2: number | null;
  box_m2: number | null;
  max_speed: number | null;
  point_count: number;
  /** JSON: simplified [[lat, lon], ...][] runs for list thumbnails. */
  preview: string | null;
  notes: string | null;
};

let db: SQLite.SQLiteDatabase | null = null;

const MIGRATIONS: string[] = [
  `
  CREATE TABLE IF NOT EXISTS routes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    status TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    active_ms INTEGER NOT NULL DEFAULT 0,
    resumed_at INTEGER,
    seg INTEGER NOT NULL DEFAULT 0,
    profile_name TEXT,
    swath_m REAL NOT NULL,
    rate_l_ha REAL,
    volume_l REAL,
    distance_m REAL NOT NULL DEFAULT 0,
    covered_m2 REAL,
    applied_m2 REAL,
    enclosed_m2 REAL,
    box_m2 REAL,
    max_speed REAL,
    point_count INTEGER NOT NULL DEFAULT 0,
    preview TEXT,
    notes TEXT
  );
  CREATE TABLE IF NOT EXISTS points (
    route_id INTEGER NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    t INTEGER NOT NULL,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    acc REAL,
    speed REAL,
    heading REAL,
    alt REAL,
    seg INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS points_route_t ON points(route_id, t);
  CREATE INDEX IF NOT EXISTS routes_started ON routes(started_at DESC);
  `,
];

export function getDb(): SQLite.SQLiteDatabase {
  if (db) return db;
  db = SQLite.openDatabaseSync('traverse.db');
  db.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    db.withTransactionSync(() => {
      db!.execSync(MIGRATIONS[version]);
      db!.execSync(`PRAGMA user_version = ${version + 1}`);
    });
    version++;
  }
  return db;
}

// ---------- routes ----------

export function createRoute(r: {
  started_at: number;
  profile_name: string;
  swath_m: number;
  rate_l_ha: number | null;
}): number {
  const res = getDb().runSync(
    `INSERT INTO routes (status, started_at, resumed_at, profile_name, swath_m, rate_l_ha)
     VALUES ('recording', ?, ?, ?, ?, ?)`,
    [r.started_at, r.started_at, r.profile_name, r.swath_m, r.rate_l_ha],
  );
  return Number(res.lastInsertRowId);
}

export function getRoute(id: number): RouteRow | null {
  return getDb().getFirstSync<RouteRow>('SELECT * FROM routes WHERE id = ?', [id]);
}

export function getActiveRoute(): RouteRow | null {
  return getDb().getFirstSync<RouteRow>(
    `SELECT * FROM routes WHERE status IN ('recording','paused') ORDER BY started_at DESC LIMIT 1`,
  );
}

export async function listRoutes(): Promise<RouteRow[]> {
  return getDb().getAllAsync<RouteRow>(`SELECT * FROM routes WHERE status = 'done' ORDER BY started_at DESC`);
}

type Updatable = Omit<RouteRow, 'id'>;
export function updateRoute(id: number, patch: Partial<Updatable>) {
  const keys = Object.keys(patch) as (keyof Updatable)[];
  if (!keys.length) return;
  const sql = `UPDATE routes SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`;
  getDb().runSync(sql, [...keys.map((k) => (patch[k] ?? null) as SQLite.SQLiteBindValue), id]);
}

export function deleteRoute(id: number) {
  const d = getDb();
  d.withTransactionSync(() => {
    d.runSync('DELETE FROM points WHERE route_id = ?', [id]);
    d.runSync('DELETE FROM routes WHERE id = ?', [id]);
  });
}

// ---------- points ----------

export function insertPoints(routeId: number, pts: TrackPoint[]) {
  if (!pts.length) return;
  const d = getDb();
  d.withTransactionSync(() => {
    const stmt = d.prepareSync(
      'INSERT INTO points (route_id, t, lat, lon, acc, speed, heading, alt, seg) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    try {
      for (const p of pts) {
        stmt.executeSync([routeId, p.t, p.lat, p.lon, p.acc, p.speed, p.heading, p.alt, p.seg]);
      }
    } finally {
      stmt.finalizeSync();
    }
  });
}

export function getPointsSync(routeId: number): TrackPoint[] {
  return getDb().getAllSync<TrackPoint>(
    'SELECT t, lat, lon, acc, speed, heading, alt, seg FROM points WHERE route_id = ? ORDER BY t',
    [routeId],
  );
}

export async function getPoints(routeId: number): Promise<TrackPoint[]> {
  return getDb().getAllAsync<TrackPoint>(
    'SELECT t, lat, lon, acc, speed, heading, alt, seg FROM points WHERE route_id = ? ORDER BY t',
    [routeId],
  );
}
