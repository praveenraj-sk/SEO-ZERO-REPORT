import { Pool } from 'pg';
import { createModuleLogger } from '../config/logger';
import { isFresh, TTL } from './pool';
import { getDomainId } from './DomainDAO';
import { SiteInfoResult } from '../types';

const log = createModuleLogger('SiteInfoDAO');

export async function getSiteInfo(pool: Pool, domain: string): Promise<SiteInfoResult | null> {
  try {
    const domainRes = await pool.query(
      `SELECT id, business_name FROM domains WHERE domain = $1`,
      [domain]
    );
    if (domainRes.rows.length === 0) { log.info(`Cache MISS: ${domain} / site-info`); return null; }
    const domainId = domainRes.rows[0].id;
    const businessName = domainRes.rows[0].business_name;

    const res = await pool.query(`SELECT * FROM site_info WHERE domain_id = $1`, [domainId]);
    if (res.rows.length === 0 || !isFresh(res.rows[0].extracted_at, TTL.site_info)) {
      log.info(`Cache MISS: ${domain} / site-info`);
      return null;
    }

    const row = res.rows[0];
    log.info(`Cache HIT: ${domain} / site-info`);
    return {
      business_name: businessName || '',
      seo_plugin: row.seo_plugin || '',
      location_target: {
        count: row.location_count,
        description: row.location_description,
        matched_areas: row.matched_areas || [],
        matched_urls: row.matched_urls || [],
        is_templated: row.location_is_templated || false,
        template_similarity: row.location_similarity || 0,
      },
    };
  } catch (err: any) {
    log.warn(`Cache get error (site-info): ${err.message}`);
    return null;
  }
}

export async function setSiteInfo(pool: Pool, domain: string, data: SiteInfoResult): Promise<void> {
  try {
    const domainId = await getDomainId(pool, domain);
    if (!domainId) return;

    await pool.query(
      `UPDATE domains SET business_name = $2, updated_at = NOW() WHERE id = $1`,
      [domainId, data.business_name]
    );

    const loc = data.location_target || { count: 0, description: '' };
    await pool.query(
      `INSERT INTO site_info (domain_id, location_count, location_description, matched_areas, matched_urls, seo_plugin, location_is_templated, location_similarity, extracted_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       ON CONFLICT (domain_id) DO UPDATE SET
         location_count = $2, location_description = $3, matched_areas = $4, matched_urls = $5, seo_plugin = $6,
         location_is_templated = $7, location_similarity = $8, extracted_at = NOW()`,
      [domainId, loc.count || 0, loc.description || '', loc.matched_areas || [], loc.matched_urls || [], data.seo_plugin || '',
       loc.is_templated || false, loc.template_similarity || 0]
    );

    log.info(`Cache SET: ${domain} / site-info`);
  } catch (err: any) {
    log.warn(`Cache set error (site-info): ${err.message}`);
  }
}
