import { Pool } from 'pg';
import { createModuleLogger } from '../config/logger';
import { isFresh, TTL } from './pool';

const log = createModuleLogger('DomainDAO');

export async function getDomainId(pool: Pool, domain: string): Promise<number | null> {
  const res = await pool.query(
    `INSERT INTO domains (domain) VALUES ($1)
     ON CONFLICT (domain) DO UPDATE SET domain = $1
     RETURNING id`,
    [domain]
  );
  return res.rows[0].id;
}

export async function setCompetitor(pool: Pool, domain: string, isCompetitor: boolean): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO domains (domain, is_competitor, updated_at) VALUES ($1, $2, NOW())
       ON CONFLICT (domain) DO UPDATE SET is_competitor = $2, updated_at = NOW()`,
      [domain, isCompetitor]
    );
  } catch (err: any) {
    log.warn(`setCompetitor error: ${err.message}`);
  }
}

export async function isCompetitor(pool: Pool, domain: string): Promise<boolean> {
  try {
    const res = await pool.query(`SELECT is_competitor FROM domains WHERE domain = $1`, [domain]);
    return res.rows[0]?.is_competitor || false;
  } catch {
    return false;
  }
}

export async function getIndexedPages(pool: Pool, domain: string): Promise<number | null> {
  try {
    const res = await pool.query(
      `SELECT indexed_pages, updated_at FROM domains WHERE domain = $1`,
      [domain]
    );
    if (res.rows.length > 0 && res.rows[0].indexed_pages > 0 && isFresh(res.rows[0].updated_at, TTL.domains)) {
      log.info(`Cache HIT: ${domain} / page-indexing`);
      return res.rows[0].indexed_pages;
    }
    log.info(`Cache MISS: ${domain} / page-indexing`);
    return null;
  } catch (err: any) {
    log.warn(`Cache get error (page-indexing): ${err.message}`);
    return null;
  }
}

export async function setIndexedPages(pool: Pool, domain: string, count: number): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO domains (domain, indexed_pages, updated_at) VALUES ($1, $2, NOW())
       ON CONFLICT (domain) DO UPDATE SET indexed_pages = $2, updated_at = NOW()`,
      [domain, count]
    );
    log.info(`Cache SET: ${domain} / page-indexing`);
  } catch (err: any) {
    log.warn(`Cache set error (page-indexing): ${err.message}`);
  }
}

export async function getPlatform(pool: Pool, domain: string): Promise<string | null> {
  try {
    const res = await pool.query(
      `SELECT platform, updated_at FROM domains WHERE domain = $1`,
      [domain]
    );
    if (res.rows.length > 0 && res.rows[0].platform && isFresh(res.rows[0].updated_at, TTL.domains)) {
      log.info(`Cache HIT: ${domain} / platform-detection`);
      return res.rows[0].platform;
    }
    log.info(`Cache MISS: ${domain} / platform-detection`);
    return null;
  } catch (err: any) {
    log.warn(`Cache get error (platform-detection): ${err.message}`);
    return null;
  }
}

export async function setPlatform(pool: Pool, domain: string, platform: string): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO domains (domain, platform, updated_at) VALUES ($1, $2, NOW())
       ON CONFLICT (domain) DO UPDATE SET platform = $2, updated_at = NOW()`,
      [domain, platform]
    );
    log.info(`Cache SET: ${domain} / platform-detection`);
  } catch (err: any) {
    log.warn(`Cache set error (platform-detection): ${err.message}`);
  }
}

export async function listDomains(pool: Pool): Promise<{ domain: string; updated_at: string; modules: string[]; is_competitor: boolean }[]> {
  try {
    const res = await pool.query(
      `SELECT d.domain, d.updated_at, d.is_competitor,
         ARRAY_REMOVE(ARRAY[
           CASE WHEN d.indexed_pages > 0 THEN 'page-indexing' END,
           CASE WHEN sm.id IS NOT NULL THEN 'seo-extraction' END,
           CASE WHEN wv.cnt > 0 THEN 'web-vitals' END,
           CASE WHEN op.id IS NOT NULL THEN 'onpage-analysis' END,
           CASE WHEN d.platform IS NOT NULL THEN 'platform-detection' END,
           CASE WHEN si.id IS NOT NULL THEN 'site-info' END,
           CASE WHEN gp.id IS NOT NULL THEN 'gbp-analysis' END
         ], NULL) AS modules
       FROM domains d
       LEFT JOIN seo_metrics sm ON sm.domain_id = d.id
       LEFT JOIN (SELECT domain_id, COUNT(*) as cnt FROM web_vitals GROUP BY domain_id) wv ON wv.domain_id = d.id
       LEFT JOIN onpage_analysis op ON op.domain_id = d.id
       LEFT JOIN site_info si ON si.domain_id = d.id
       LEFT JOIN gbp_profiles gp ON gp.domain_id = d.id
       ORDER BY d.updated_at DESC`
    );
    return res.rows.map((r: any) => ({
      domain: r.domain,
      updated_at: r.updated_at,
      modules: r.modules || [],
      is_competitor: r.is_competitor || false,
    }));
  } catch (err: any) {
    log.warn(`listDomains error: ${err.message}`);
    return [];
  }
}
