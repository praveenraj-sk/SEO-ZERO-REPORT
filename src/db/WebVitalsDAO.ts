import { Pool } from 'pg';
import { createModuleLogger } from '../config/logger';
import { isFresh, TTL } from './pool';
import { getDomainId } from './DomainDAO';
import { WebVitalsResult } from '../types';

const log = createModuleLogger('WebVitalsDAO');

export async function getWebVitals(pool: Pool, domain: string): Promise<WebVitalsResult | null> {
  try {
    const domainRes = await pool.query(`SELECT id FROM domains WHERE domain = $1`, [domain]);
    if (domainRes.rows.length === 0) { log.info(`Cache MISS: ${domain} / web-vitals`); return null; }
    const domainId = domainRes.rows[0].id;

    const res = await pool.query(`SELECT * FROM web_vitals WHERE domain_id = $1`, [domainId]);
    if (res.rows.length === 0) { log.info(`Cache MISS: ${domain} / web-vitals`); return null; }

    if (!isFresh(res.rows[0].extracted_at, TTL.web_vitals)) {
      log.info(`Cache MISS: ${domain} / web-vitals (expired)`);
      return null;
    }

    const result: any = {};
    for (const row of res.rows) {
      result[row.device] = {
        score: row.score,
        fcp: row.fcp,
        lcp: row.lcp,
        cls: row.cls,
        tbt: row.tbt,
        speed_index: row.speed_index,
      };
    }

    log.info(`Cache HIT: ${domain} / web-vitals`);
    return result as WebVitalsResult;
  } catch (err: any) {
    log.warn(`Cache get error (web-vitals): ${err.message}`);
    return null;
  }
}

export async function setWebVitals(pool: Pool, domain: string, data: WebVitalsResult): Promise<void> {
  try {
    const domainId = await getDomainId(pool, domain);
    if (!domainId) return;

    for (const device of ['mobile', 'desktop'] as const) {
      const vitals = data[device];
      if (!vitals || !vitals.score) continue;
      await pool.query(
        `INSERT INTO web_vitals (domain_id, device, score, fcp, lcp, cls, tbt, speed_index, extracted_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
         ON CONFLICT (domain_id, device) DO UPDATE SET
           score = $3, fcp = $4, lcp = $5, cls = $6, tbt = $7, speed_index = $8, extracted_at = NOW()`,
        [domainId, device, vitals.score, vitals.fcp, vitals.lcp, vitals.cls, vitals.tbt, vitals.speed_index]
      );
    }

    log.info(`Cache SET: ${domain} / web-vitals`);
  } catch (err: any) {
    log.warn(`Cache set error (web-vitals): ${err.message}`);
  }
}
