import { Pool } from 'pg';
import { createModuleLogger } from '../config/logger';
import { isFresh, TTL } from './pool';
import { getDomainId } from './DomainDAO';
import { GbpResult } from '../types';

const log = createModuleLogger('GbpDAO');

export async function getGbp(pool: Pool, domain: string): Promise<GbpResult | null> {
  try {
    const domainRes = await pool.query(`SELECT id FROM domains WHERE domain = $1`, [domain]);
    if (domainRes.rows.length === 0) { log.info(`Cache MISS: ${domain} / gbp-analysis`); return null; }
    const domainId = domainRes.rows[0].id;

    const res = await pool.query(`SELECT * FROM gbp_profiles WHERE domain_id = $1`, [domainId]);
    if (res.rows.length === 0 || !isFresh(res.rows[0].extracted_at, TTL.gbp_profiles)) {
      log.info(`Cache MISS: ${domain} / gbp-analysis`);
      return null;
    }

    const row = res.rows[0];
    const reviewRes = await pool.query(
      `SELECT author, rating, text, relative_time FROM gbp_reviews WHERE gbp_id = $1`,
      [row.id]
    );

    log.info(`Cache HIT: ${domain} / gbp-analysis`);
    return {
      has_gbp: row.has_gbp,
      rating: parseFloat(row.rating) || 0,
      review_count: row.review_count,
      top_reviews: row.top_reviews || [],
      review_details: reviewRes.rows.map((r: any) => ({
        author: r.author,
        rating: r.rating,
        text: r.text,
        relative_time: r.relative_time,
      })),
      about_text: row.about_text || '',
      recent_posts: row.recent_posts || [],
      photo_count: row.photo_count,
      owner_photos: row.owner_photos,
      customer_photos: row.customer_photos,
      display_name: row.display_name || '',
      google_maps_url: row.google_maps_url || '',
    };
  } catch (err: any) {
    log.warn(`Cache get error (gbp-analysis): ${err.message}`);
    return null;
  }
}

export async function setGbp(pool: Pool, domain: string, data: GbpResult): Promise<void> {
  try {
    const domainId = await getDomainId(pool, domain);
    if (!domainId) return;

    const res = await pool.query(
      `INSERT INTO gbp_profiles (domain_id, has_gbp, rating, review_count, about_text, photo_count,
         owner_photos, customer_photos, display_name, google_maps_url, top_reviews, recent_posts, extracted_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
       ON CONFLICT (domain_id) DO UPDATE SET
         has_gbp = $2, rating = $3, review_count = $4, about_text = $5, photo_count = $6,
         owner_photos = $7, customer_photos = $8, display_name = $9, google_maps_url = $10,
         top_reviews = $11, recent_posts = $12, extracted_at = NOW()
       RETURNING id`,
      [domainId, data.has_gbp, data.rating || 0, data.review_count || 0, data.about_text || '',
       data.photo_count || 0, data.owner_photos || 0, data.customer_photos || 0,
       data.display_name || '', data.google_maps_url || '',
       data.top_reviews || [], data.recent_posts || []]
    );

    const gbpId = res.rows[0].id;
    await pool.query(`DELETE FROM gbp_reviews WHERE gbp_id = $1`, [gbpId]);
    for (const review of data.review_details || []) {
      await pool.query(
        `INSERT INTO gbp_reviews (gbp_id, author, rating, text, relative_time)
         VALUES ($1, $2, $3, $4, $5)`,
        [gbpId, review.author || '', review.rating || 0, review.text || '', review.relative_time || '']
      );
    }

    log.info(`Cache SET: ${domain} / gbp-analysis`);
  } catch (err: any) {
    log.warn(`Cache set error (gbp-analysis): ${err.message}`);
  }
}
