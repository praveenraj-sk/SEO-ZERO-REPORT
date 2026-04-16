import { Pool } from 'pg';
import { createModuleLogger } from '../config/logger';

const log = createModuleLogger('DB');

export const TTL = {
  domains: 720,         // 30 days
  seo_metrics: 168,     // 7 days
  keywords: 168,        // 7 days
  web_vitals: 24,       // 1 day
  onpage_analysis: 72,  // 3 days
  gbp_profiles: 72,     // 3 days
  site_info: 168,       // 7 days
};

let _pool: Pool | null = null;
let _ready = false;

export async function initDb(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  try {
    _pool = new Pool(
      connectionString
        ? { connectionString }
        : {
            host: process.env.PG_HOST || 'localhost',
            port: parseInt(process.env.PG_PORT || '5432'),
            database: process.env.PG_DATABASE || 'seo_analytics',
            user: process.env.PG_USER || 'praveen',
            password: process.env.PG_PASSWORD || '',
          }
    );
    await _pool.query('SELECT 1');
    _ready = true;
    log.info('DB pool connected');
  } catch (err: any) {
    log.warn(`DB unavailable (running without cache): ${err.message}`);
    _pool = null;
    _ready = false;
  }
}

export function getPool(): Pool | null {
  return _pool;
}

export function isDbReady(): boolean {
  return _ready;
}

export function isFresh(extractedAt: Date | string, ttlHours: number): boolean {
  return Date.now() - new Date(extractedAt).getTime() < ttlHours * 3600 * 1000;
}

export async function closeDb(): Promise<void> {
  if (_pool) {
    await _pool.end();
    _pool = null;
    _ready = false;
  }
}
