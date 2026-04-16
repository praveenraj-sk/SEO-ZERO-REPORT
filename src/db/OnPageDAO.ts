import { Pool } from 'pg';
import { createModuleLogger } from '../config/logger';
import { isFresh, TTL } from './pool';
import { getDomainId } from './DomainDAO';
import { OnPageResult } from '../types';

const log = createModuleLogger('OnPageDAO');

export async function getOnPage(pool: Pool, domain: string): Promise<OnPageResult | null> {
  try {
    const domainRes = await pool.query(`SELECT id FROM domains WHERE domain = $1`, [domain]);
    if (domainRes.rows.length === 0) { log.info(`Cache MISS: ${domain} / onpage-analysis`); return null; }
    const domainId = domainRes.rows[0].id;

    const res = await pool.query(`SELECT * FROM onpage_analysis WHERE domain_id = $1`, [domainId]);
    if (res.rows.length === 0 || !isFresh(res.rows[0].extracted_at, TTL.onpage_analysis)) {
      log.info(`Cache MISS: ${domain} / onpage-analysis`);
      return null;
    }

    const pagesRes = await pool.query(
      `SELECT url, title, title_length, meta_desc, meta_desc_length,
              h1_count, canonical_url, canonical_matches, is_noindex, is_wrong_section
       FROM onpage_pages WHERE domain_id = $1`,
      [domainId]
    );
    const pages = pagesRes.rows;

    const row = res.rows[0];
    log.info(`Cache HIT: ${domain} / onpage-analysis (${pages.length} pages)`);
    return {
      total_images: row.total_images,
      missing_alt: row.missing_alt,
      large_images: row.large_images,
      max_image_size_kb: row.max_image_size_kb,
      image_formats: row.image_formats || [],
      has_schema: row.has_schema,
      schema_types: row.schema_types || [],
      blog_count: row.blog_count,
      pages_crawled: row.pages_crawled || 0,
      crawl_mode: row.crawl_mode || 'full_site',
      has_custom_404: row.has_custom_404 || false,
      total_pages: row.total_pages || 0,
      has_sitemap: row.has_sitemap || false,
      sitemap_url: row.sitemap_url || '',
      has_robots_txt: row.has_robots_txt || false,
      robots_disallow_all: row.robots_disallow_all || false,
      unminified_js_css_count: row.unminified_js_css_count || 0,
      low_text_html_pages: row.low_text_html_pages || [],
      underscore_url_pages: row.underscore_url_pages || [],
      health_score: row.health_score || 0,
      noindex_pages:            pages.filter(p => p.is_noindex).map(p => p.url),
      wrong_section_pages:      pages.filter(p => p.is_wrong_section).map(p => p.url),
      h1_missing_pages:         pages.filter(p => p.h1_count === 0).map(p => p.url),
      h1_multiple_pages:        pages.filter(p => p.h1_count > 1).map(p => ({ url: p.url, count: p.h1_count })),
      canonical_missing_pages:  pages.filter(p => p.canonical_url === null).map(p => p.url),
      canonical_mismatch_pages: pages.filter(p => p.canonical_matches === false).map(p => ({ url: p.url, canonical: p.canonical_url || '' })),
      page_meta: pages.map(p => ({
        url: p.url,
        title: p.title || '',
        title_length: p.title_length || 0,
        desc: p.meta_desc || '',
        desc_length: p.meta_desc_length || 0,
      })),
    };
  } catch (err: any) {
    log.warn(`Cache get error (onpage-analysis): ${err.message}`);
    return null;
  }
}

export async function setOnPage(pool: Pool, domain: string, data: OnPageResult): Promise<void> {
  try {
    const domainId = await getDomainId(pool, domain);
    if (!domainId) return;

    await pool.query(
      `INSERT INTO onpage_analysis
         (domain_id, total_images, missing_alt, large_images, max_image_size_kb,
          image_formats, has_schema, schema_types, blog_count, pages_crawled, crawl_mode,
          has_custom_404, total_pages, has_sitemap, sitemap_url, has_robots_txt,
          robots_disallow_all, extracted_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,NOW())
       ON CONFLICT (domain_id) DO UPDATE SET
         total_images=$2, missing_alt=$3, large_images=$4, max_image_size_kb=$5,
         image_formats=$6, has_schema=$7, schema_types=$8, blog_count=$9,
         pages_crawled=$10, crawl_mode=$11, has_custom_404=$12, total_pages=$13,
         has_sitemap=$14, sitemap_url=$15, has_robots_txt=$16,
         robots_disallow_all=$17, extracted_at=NOW()`,
      [domainId,
       data.total_images, data.missing_alt, data.large_images, data.max_image_size_kb,
       data.image_formats || [], data.has_schema, data.schema_types || [], data.blog_count,
       data.pages_crawled || 0, data.crawl_mode || 'full_site',
       data.has_custom_404 || false, data.total_pages || 0,
       data.has_sitemap || false, data.sitemap_url || '',
       data.has_robots_txt || false, data.robots_disallow_all || false]
    );

    await pool.query(`DELETE FROM onpage_pages WHERE domain_id = $1`, [domainId]);

    // Build a combined map of all page URLs
    const pageMap = new Map<string, {
      title: string; title_length: number; meta_desc: string; meta_desc_length: number;
      h1_count: number; canonical_url: string | null; canonical_matches: boolean | null;
      is_noindex: boolean; is_wrong_section: boolean;
    }>();

    const getOrCreate = (url: string) => {
      if (!pageMap.has(url)) pageMap.set(url, {
        title: '', title_length: 0, meta_desc: '', meta_desc_length: 0,
        h1_count: 1, canonical_url: null, canonical_matches: null,
        is_noindex: false, is_wrong_section: false,
      });
      return pageMap.get(url)!;
    };

    for (const pm of data.page_meta || []) {
      const p = getOrCreate(pm.url);
      p.title = pm.title || '';
      p.title_length = pm.title_length || 0;
      p.meta_desc = pm.desc || '';
      p.meta_desc_length = pm.desc_length || 0;
    }
    for (const url of data.noindex_pages || [])           getOrCreate(url).is_noindex = true;
    for (const url of data.wrong_section_pages || [])     getOrCreate(url).is_wrong_section = true;
    for (const url of data.h1_missing_pages || [])        getOrCreate(url).h1_count = 0;
    for (const item of data.h1_multiple_pages || [])      getOrCreate(item.url).h1_count = item.count;
    for (const url of data.canonical_missing_pages || []) {
      const p = getOrCreate(url);
      p.canonical_url = null;
      p.canonical_matches = null;
    }
    for (const item of data.canonical_mismatch_pages || []) {
      const p = getOrCreate(item.url);
      p.canonical_url = item.canonical;
      p.canonical_matches = false;
    }

    for (const [url, p] of pageMap) {
      await pool.query(
        `INSERT INTO onpage_pages
           (domain_id, url, title, title_length, meta_desc, meta_desc_length,
            h1_count, canonical_url, canonical_matches, is_noindex, is_wrong_section, extracted_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())`,
        [domainId, url, p.title, p.title_length, p.meta_desc, p.meta_desc_length,
         p.h1_count, p.canonical_url, p.canonical_matches, p.is_noindex, p.is_wrong_section]
      );
    }

    log.info(`Cache SET: ${domain} / onpage-analysis (${pageMap.size} pages)`);
  } catch (err: any) {
    log.warn(`Cache set error (onpage-analysis): ${err.message}`);
  }
}
