import { Pool } from 'pg';
import { createModuleLogger } from '../config/logger';
import { parseMetric } from '../utils/parseMetric';
import { isFresh, TTL } from './pool';
import { getDomainId } from './DomainDAO';
import { SeoMetrics } from '../types';

const log = createModuleLogger('SeoMetricsDAO');

export async function getSeoMetrics(pool: Pool, domain: string): Promise<SeoMetrics | null> {
  try {
    const domainRes = await pool.query(`SELECT id FROM domains WHERE domain = $1`, [domain]);
    if (domainRes.rows.length === 0) { log.info(`Cache MISS: ${domain} / seo-extraction`); return null; }
    const domainId = domainRes.rows[0].id;

    const seoRes = await pool.query(`SELECT * FROM seo_metrics WHERE domain_id = $1`, [domainId]);
    if (seoRes.rows.length === 0 || !isFresh(seoRes.rows[0].extracted_at, TTL.seo_metrics)) {
      log.info(`Cache MISS: ${domain} / seo-extraction`);
      return null;
    }

    const row = seoRes.rows[0];
    const kwRes = await pool.query(
      `SELECT keyword, volume, position, relevance_score FROM keywords WHERE domain_id = $1`,
      [domainId]
    );

    log.info(`Cache HIT: ${domain} / seo-extraction`);
    return {
      domain,
      authority_score: row.authority_score,
      organic_traffic: row.organic_traffic,
      organic_keywords: row.organic_keywords,
      backlinks: row.backlinks,
      top_10_keywords_count: row.top_10_keywords_count,
      top_keywords: kwRes.rows.map((k: any) => ({
        keyword: k.keyword,
        volume: k.volume,
        position: k.position,
        relevance_score: k.relevance_score,
      })),
    };
  } catch (err: any) {
    log.warn(`Cache get error (seo-extraction): ${err.message}`);
    return null;
  }
}

export async function setSeoMetrics(pool: Pool, domain: string, data: SeoMetrics): Promise<void> {
  try {
    const domainId = await getDomainId(pool, domain);
    if (!domainId) return;

    await pool.query(
      `INSERT INTO seo_metrics (domain_id, authority_score, organic_traffic, organic_keywords, backlinks, top_10_keywords_count, extracted_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (domain_id) DO UPDATE SET
         authority_score = $2, organic_traffic = $3, organic_keywords = $4, backlinks = $5, top_10_keywords_count = $6, extracted_at = NOW()`,
      [domainId, parseMetric(data.authority_score), parseMetric(data.organic_traffic),
       parseMetric(data.organic_keywords), parseMetric(data.backlinks), data.top_10_keywords_count || 0]
    );

    await pool.query(`DELETE FROM keywords WHERE domain_id = $1`, [domainId]);
    for (const kw of data.top_keywords || []) {
      await pool.query(
        `INSERT INTO keywords (domain_id, keyword, volume, position, relevance_score, extracted_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [domainId, kw.keyword, parseInt(String(kw.volume)) || 0, kw.position || 0, kw.relevance_score || 0]
      );
    }

    log.info(`Cache SET: ${domain} / seo-extraction`);
  } catch (err: any) {
    log.warn(`Cache set error (seo-extraction): ${err.message}`);
  }
}
