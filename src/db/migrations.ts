import { Pool } from 'pg';
import { createModuleLogger } from '../config/logger';

const log = createModuleLogger('Migrations');

export async function runMigrations(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS domains (
      id SERIAL PRIMARY KEY,
      domain VARCHAR(255) UNIQUE NOT NULL,
      platform VARCHAR(100),
      business_name VARCHAR(255),
      indexed_pages INTEGER DEFAULT 0,
      is_competitor BOOLEAN DEFAULT FALSE,
      updated_at TIMESTAMP DEFAULT NOW()
    )
  `);

  // Migration: add is_competitor to existing tables
  await pool.query(`
    ALTER TABLE domains ADD COLUMN IF NOT EXISTS is_competitor BOOLEAN DEFAULT FALSE
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS seo_metrics (
      id SERIAL PRIMARY KEY,
      domain_id INTEGER NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
      authority_score INTEGER DEFAULT 0,
      organic_traffic INTEGER DEFAULT 0,
      organic_keywords INTEGER DEFAULT 0,
      backlinks INTEGER DEFAULT 0,
      top_10_keywords_count INTEGER DEFAULT 0,
      extracted_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(domain_id)
    )
  `);

  // Migration: add organic_keywords to existing tables
  await pool.query(`
    ALTER TABLE seo_metrics ADD COLUMN IF NOT EXISTS organic_keywords INTEGER DEFAULT 0
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS keywords (
      id SERIAL PRIMARY KEY,
      domain_id INTEGER NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
      keyword VARCHAR(255) NOT NULL,
      volume INTEGER DEFAULT 0,
      position INTEGER DEFAULT 0,
      relevance_score DECIMAL(5,2) DEFAULT 0,
      extracted_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS web_vitals (
      id SERIAL PRIMARY KEY,
      domain_id INTEGER NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
      device VARCHAR(10) NOT NULL,
      score INTEGER DEFAULT 0,
      fcp VARCHAR(20),
      lcp VARCHAR(20),
      cls VARCHAR(20),
      tbt VARCHAR(20),
      speed_index VARCHAR(20),
      extracted_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(domain_id, device)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS onpage_analysis (
      id SERIAL PRIMARY KEY,
      domain_id INTEGER NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
      total_images INTEGER DEFAULT 0,
      missing_alt INTEGER DEFAULT 0,
      large_images INTEGER DEFAULT 0,
      max_image_size_kb INTEGER DEFAULT 0,
      image_formats TEXT[] DEFAULT '{}',
      has_schema BOOLEAN DEFAULT FALSE,
      schema_types TEXT[] DEFAULT '{}',
      blog_count INTEGER DEFAULT 0,
      pages_crawled INTEGER DEFAULT 0,
      crawl_mode VARCHAR(20) DEFAULT 'full_site',
      has_custom_404 BOOLEAN DEFAULT FALSE,
      total_pages INTEGER DEFAULT 0,
      has_sitemap BOOLEAN DEFAULT FALSE,
      sitemap_url VARCHAR(500) DEFAULT '',
      has_robots_txt BOOLEAN DEFAULT FALSE,
      robots_disallow_all BOOLEAN DEFAULT FALSE,
      extracted_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(domain_id)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS onpage_pages (
      id SERIAL PRIMARY KEY,
      domain_id INTEGER NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
      url VARCHAR(2000) NOT NULL,
      title TEXT DEFAULT '',
      title_length INTEGER DEFAULT 0,
      meta_desc TEXT DEFAULT '',
      meta_desc_length INTEGER DEFAULT 0,
      h1_count INTEGER DEFAULT 0,
      canonical_url TEXT DEFAULT NULL,
      canonical_matches BOOLEAN DEFAULT NULL,
      is_noindex BOOLEAN DEFAULT FALSE,
      is_wrong_section BOOLEAN DEFAULT FALSE,
      extracted_at TIMESTAMP DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS onpage_pages_domain_id_idx ON onpage_pages(domain_id)
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS gbp_profiles (
      id SERIAL PRIMARY KEY,
      domain_id INTEGER NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
      has_gbp BOOLEAN DEFAULT FALSE,
      rating DECIMAL(2,1) DEFAULT 0,
      review_count INTEGER DEFAULT 0,
      about_text TEXT DEFAULT '',
      photo_count INTEGER DEFAULT 0,
      owner_photos INTEGER DEFAULT 0,
      customer_photos INTEGER DEFAULT 0,
      display_name VARCHAR(255) DEFAULT '',
      google_maps_url TEXT DEFAULT '',
      top_reviews TEXT[] DEFAULT '{}',
      recent_posts TEXT[] DEFAULT '{}',
      extracted_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(domain_id)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS gbp_reviews (
      id SERIAL PRIMARY KEY,
      gbp_id INTEGER NOT NULL REFERENCES gbp_profiles(id) ON DELETE CASCADE,
      author VARCHAR(255),
      rating INTEGER DEFAULT 0,
      text TEXT DEFAULT '',
      relative_time VARCHAR(50) DEFAULT ''
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS site_info (
      id SERIAL PRIMARY KEY,
      domain_id INTEGER NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
      location_count INTEGER DEFAULT 0,
      location_description TEXT DEFAULT '',
      matched_areas TEXT[] DEFAULT '{}',
      matched_urls TEXT[] DEFAULT '{}',
      seo_plugin VARCHAR(100) DEFAULT '',
      extracted_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(domain_id)
    )
  `);

  // Migration: add seo_plugin to existing site_info tables
  await pool.query(`
    ALTER TABLE site_info ADD COLUMN IF NOT EXISTS seo_plugin VARCHAR(100) DEFAULT ''
  `);

  // Migration: add templated location page detection columns
  await pool.query(`
    ALTER TABLE site_info ADD COLUMN IF NOT EXISTS location_is_templated BOOLEAN DEFAULT FALSE
  `);
  await pool.query(`
    ALTER TABLE site_info ADD COLUMN IF NOT EXISTS location_similarity INTEGER DEFAULT 0
  `);

  // GrapesJS editor-v2: report projects with block-based layout
  await pool.query(`
    CREATE TABLE IF NOT EXISTS report_projects (
      id             SERIAL PRIMARY KEY,
      report_id      UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
      domain         VARCHAR(255) NOT NULL,
      business_name  VARCHAR(255) NOT NULL,
      title          VARCHAR(500) DEFAULT 'SEO Site Audit Report',
      gjs_components JSONB NOT NULL DEFAULT '[]',
      gjs_styles     JSONB NOT NULL DEFAULT '[]',
      seo_data       JSONB NOT NULL DEFAULT '{}',
      created_at     TIMESTAMP DEFAULT NOW(),
      updated_at     TIMESTAMP DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS report_projects_domain_idx ON report_projects(domain)
  `);

  log.info('All tables verified/created');
}
