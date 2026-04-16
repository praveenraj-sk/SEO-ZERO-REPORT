import { createModuleLogger } from '../config/logger';
import { initDb, getPool, isDbReady, closeDb } from '../db/pool';
import { runMigrations } from '../db/migrations';
import * as DomainDAO from '../db/DomainDAO';
import * as SeoMetricsDAO from '../db/SeoMetricsDAO';
import * as WebVitalsDAO from '../db/WebVitalsDAO';
import * as OnPageDAO from '../db/OnPageDAO';
import * as GbpDAO from '../db/GbpDAO';
import * as SiteInfoDAO from '../db/SiteInfoDAO';
import { SeoMetrics, WebVitalsResult, OnPageResult, GbpResult, SiteInfoResult } from '../types';

const log = createModuleLogger('Cache');

class CacheService {
  async init(): Promise<void> {
    await initDb();
    const pool = getPool();
    if (pool) {
      await runMigrations(pool);
      log.info('Cache service initialized (PostgreSQL — normalized tables)');
    }
  }

  // ─── Domain ───

  async setCompetitor(domain: string, isCompetitor: boolean): Promise<void> {
    if (!isDbReady() || !getPool()) return;
    await DomainDAO.setCompetitor(getPool()!, domain, isCompetitor);
  }

  async isCompetitor(domain: string): Promise<boolean> {
    if (!isDbReady() || !getPool()) return false;
    return DomainDAO.isCompetitor(getPool()!, domain);
  }

  // ─── Page Indexing ───

  async getIndexedPages(domain: string): Promise<number | null> {
    if (!isDbReady() || !getPool()) return null;
    return DomainDAO.getIndexedPages(getPool()!, domain);
  }

  async setIndexedPages(domain: string, count: number): Promise<void> {
    if (!isDbReady() || !getPool()) return;
    await DomainDAO.setIndexedPages(getPool()!, domain, count);
  }

  // ─── Platform Detection ───

  async getPlatform(domain: string): Promise<string | null> {
    if (!isDbReady() || !getPool()) return null;
    return DomainDAO.getPlatform(getPool()!, domain);
  }

  async setPlatform(domain: string, platform: string): Promise<void> {
    if (!isDbReady() || !getPool()) return;
    await DomainDAO.setPlatform(getPool()!, domain, platform);
  }

  // ─── SEO Metrics ───

  async getSeoMetrics(domain: string): Promise<SeoMetrics | null> {
    if (!isDbReady() || !getPool()) return null;
    return SeoMetricsDAO.getSeoMetrics(getPool()!, domain);
  }

  async setSeoMetrics(domain: string, data: SeoMetrics): Promise<void> {
    if (!isDbReady() || !getPool()) return;
    await SeoMetricsDAO.setSeoMetrics(getPool()!, domain, data);
  }

  // ─── Web Vitals ───

  async getWebVitals(domain: string): Promise<WebVitalsResult | null> {
    if (!isDbReady() || !getPool()) return null;
    return WebVitalsDAO.getWebVitals(getPool()!, domain);
  }

  async setWebVitals(domain: string, data: WebVitalsResult): Promise<void> {
    if (!isDbReady() || !getPool()) return;
    await WebVitalsDAO.setWebVitals(getPool()!, domain, data);
  }

  // ─── On-Page Analysis ───

  async getOnPage(domain: string): Promise<OnPageResult | null> {
    if (!isDbReady() || !getPool()) return null;
    return OnPageDAO.getOnPage(getPool()!, domain);
  }

  async setOnPage(domain: string, data: OnPageResult): Promise<void> {
    if (!isDbReady() || !getPool()) return;
    await OnPageDAO.setOnPage(getPool()!, domain, data);
  }

  // ─── GBP Analysis ───

  async getGbp(domain: string): Promise<GbpResult | null> {
    if (!isDbReady() || !getPool()) return null;
    return GbpDAO.getGbp(getPool()!, domain);
  }

  async setGbp(domain: string, data: GbpResult): Promise<void> {
    if (!isDbReady() || !getPool()) return;
    await GbpDAO.setGbp(getPool()!, domain, data);
  }

  // ─── Site Info ───

  async getSiteInfo(domain: string): Promise<SiteInfoResult | null> {
    if (!isDbReady() || !getPool()) return null;
    return SiteInfoDAO.getSiteInfo(getPool()!, domain);
  }

  async setSiteInfo(domain: string, data: SiteInfoResult): Promise<void> {
    if (!isDbReady() || !getPool()) return;
    await SiteInfoDAO.setSiteInfo(getPool()!, domain, data);
  }

  // ─── List Domains ───

  async listDomains(): Promise<{ domain: string; updated_at: string; modules: string[]; is_competitor: boolean }[]> {
    if (!isDbReady() || !getPool()) return [];
    return DomainDAO.listDomains(getPool()!);
  }

  // ─── Utility ───

  async close(): Promise<void> {
    await closeDb();
  }

  isReady(): boolean {
    return isDbReady();
  }
}

export const cacheService = new CacheService();
