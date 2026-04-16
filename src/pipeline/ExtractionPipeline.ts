import { createModuleLogger } from '../config/logger';
import { sseService } from '../services/SseService';
import { browserService } from '../services/BrowserService';
import { cacheService } from '../services/CacheService';
import { PipelineStep, SeoMetrics, WebVitalsResult, OnPageResult, SiteInfoResult, GbpResult } from '../types';

import { PageIndexer } from '../modules/PageIndexer';
import { SerpApiSeoExtractor } from '../modules/SerpApiSeoExtractor';
import { WebVitals } from '../modules/WebVitals';
import { OnPageAnalyzer } from '../modules/OnPageAnalyzer';
import { PlatformDetector } from '../modules/PlatformDetector';
import { SiteInfoDetector } from '../modules/SiteInfoDetector';
import { GbpAnalyzer } from '../modules/GbpAnalyzer';

const log = createModuleLogger('Extraction');

const STEPS: { id: string; label: string }[] = [
  { id: 'page-indexing', label: 'Counting Indexed Pages' },
  { id: 'seo-extraction', label: 'Extracting SEO Rankings (SerpAPI)' },
  { id: 'web-vitals', label: 'Analyzing Core Web Vitals' },
  { id: 'onpage-analysis', label: 'On-Page SEO Analysis' },
  { id: 'platform-detection', label: 'Detecting Website Platforms' },
  { id: 'site-info', label: 'Detecting Business Info' },
  { id: 'gbp-analysis', label: 'Google Business Profile Analysis' },
];

export class ExtractionPipeline {
  private runId: string;
  private domains: string[];
  private service: string;
  private location: string;
  private force: boolean;
  private competitors: Set<string>;
  private onpageUrls: Record<string, string[]>;
  private mapsUrls: Record<string, string>;
  private businessNames: Record<string, string>;

  constructor(runId: string, domains: string[], service: string, location: string, force: boolean = false, competitors: Set<string> = new Set(), onpageUrls: Record<string, string[]> = {}, mapsUrls: Record<string, string> = {}, businessNames: Record<string, string> = {}) {
    this.runId = runId;
    this.domains = domains;
    this.service = service;
    this.location = location;
    this.force = force;
    this.competitors = competitors;
    this.onpageUrls = onpageUrls;
    this.mapsUrls = mapsUrls;
    this.businessNames = businessNames;
  }

  private emitStep(stepId: string, status: PipelineStep['status'], detail?: string, error?: string) {
    const step = STEPS.find((s) => s.id === stepId);
    sseService.emit(this.runId, {
      type: 'step_update',
      data: {
        id: stepId,
        label: step?.label || stepId,
        status,
        detail,
        error,
      },
    });
  }

  private emitAllPending() {
    for (const step of STEPS) {
      this.emitStep(step.id, 'pending');
    }
  }

  // When force=true, skip cache and always extract fresh
  private async shouldExtract(domain: string, getCached: () => Promise<any>): Promise<boolean> {
    if (this.force) return true;
    const cached = await getCached();
    return cached === null;
  }

  async run(): Promise<void> {
    log.info(`Starting extraction for: ${this.domains.join(', ')} (force=${this.force})`);
    this.emitAllPending();

    try {
      // Store competitor flag for all domains
      for (const d of this.domains) {
        await cacheService.setCompetitor(d, this.competitors.has(d));
      }

      // Step 1: Indexed Pages
      this.emitStep('page-indexing', 'running');
      const toIndex: string[] = [];
      for (const d of this.domains) {
        if (await this.shouldExtract(d, () => cacheService.getIndexedPages(d))) toIndex.push(d);
      }
      if (toIndex.length > 0) {
        const indexer = new PageIndexer(toIndex);
        const freshIndexed = await indexer.countAll();
        for (const [d, count] of Object.entries(freshIndexed)) {
          await cacheService.setIndexedPages(d, count);
        }
      }
      this.emitStep('page-indexing', 'done', `${toIndex.length} extracted`);

      // Step 2: SEO Extraction via SerpAPI (keyword rankings per domain)
      this.emitStep('seo-extraction', 'running');
      const toSeo: string[] = [];
      for (const d of this.domains) {
        if (await this.shouldExtract(d, () => cacheService.getSeoMetrics(d))) toSeo.push(d);
      }
      if (toSeo.length > 0) {
        const extractor = new SerpApiSeoExtractor(this.service, this.location);
        const freshSeo = await extractor.extractAll(toSeo);
        for (const entry of freshSeo) {
          await cacheService.setSeoMetrics(entry.domain, entry);
        }
      }
      this.emitStep('seo-extraction', 'done', `${toSeo.length} extracted`);

      // Step 3: Web Vitals
      this.emitStep('web-vitals', 'running');
      const toVitals: string[] = [];
      for (const d of this.domains) {
        if (await this.shouldExtract(d, () => cacheService.getWebVitals(d))) toVitals.push(d);
      }
      if (toVitals.length > 0) {
        const vitalsAnalyzer = new WebVitals(toVitals);
        const freshVitals = await vitalsAnalyzer.analyzeAll();
        for (const [d, data] of Object.entries(freshVitals)) {
          await cacheService.setWebVitals(d, data);
        }
      }
      this.emitStep('web-vitals', 'done', `${toVitals.length} extracted`);

      // Step 4: On-Page Analysis (skipped for competitor domains)
      this.emitStep('onpage-analysis', 'running');
      const toOnpage: string[] = [];
      log.info(`OnPage step — domains=[${this.domains.join(', ')}], competitors=[${[...this.competitors].join(', ') || 'none'}]`);
      for (const d of this.domains) {
        log.info(`  checking ${d}: isCompetitor=${this.competitors.has(d)}`);
        if (this.competitors.has(d)) continue; // skip competitors
        if (await this.shouldExtract(d, () => cacheService.getOnPage(d))) toOnpage.push(d);
      }
      const skippedCompetitors = this.domains.filter(d => this.competitors.has(d)).length;
      if (toOnpage.length > 0) {
        const onpage = new OnPageAnalyzer(toOnpage, this.onpageUrls);
        const freshOnpage = await onpage.analyzeAll();
        for (const [d, data] of Object.entries(freshOnpage)) {
          await cacheService.setOnPage(d, data);
        }
      }
      const onpageDetail = skippedCompetitors > 0
        ? `${toOnpage.length} extracted, ${skippedCompetitors} skipped (competitor)`
        : `${toOnpage.length} extracted`;
      this.emitStep('onpage-analysis', 'done', onpageDetail);

      // Step 5: Platform Detection
      this.emitStep('platform-detection', 'running');
      const toPlatform: string[] = [];
      for (const d of this.domains) {
        if (await this.shouldExtract(d, () => cacheService.getPlatform(d))) toPlatform.push(d);
      }
      if (toPlatform.length > 0) {
        const platformDetector = new PlatformDetector(toPlatform);
        const freshPlatforms = await platformDetector.detectAll();
        for (const [d, platform] of Object.entries(freshPlatforms)) {
          await cacheService.setPlatform(d, platform);
        }
      }
      this.emitStep('platform-detection', 'done', `${toPlatform.length} extracted`);

      // Step 6: Site Info
      this.emitStep('site-info', 'running');
      const toSiteInfo: string[] = [];
      for (const d of this.domains) {
        if (await this.shouldExtract(d, () => cacheService.getSiteInfo(d))) toSiteInfo.push(d);
      }
      if (toSiteInfo.length > 0) {
        const siteInfo = new SiteInfoDetector(toSiteInfo, this.location);
        const freshSiteInfo = await siteInfo.detectAll();
        for (const [d, data] of Object.entries(freshSiteInfo)) {
          if (this.businessNames[d]) {
            data.business_name = this.businessNames[d];
          }
          await cacheService.setSiteInfo(d, data);
        }
      }
      // For cached domains, still apply business name override if provided
      for (const d of this.domains) {
        if (!toSiteInfo.includes(d) && this.businessNames[d]) {
          const cached = await cacheService.getSiteInfo(d);
          if (cached) {
            cached.business_name = this.businessNames[d];
            await cacheService.setSiteInfo(d, cached);
          }
        }
      }
      this.emitStep('site-info', 'done', `${toSiteInfo.length} extracted`);

      // Step 7: GBP Analysis
      this.emitStep('gbp-analysis', 'running');
      const toGbp: string[] = [];
      for (const d of this.domains) {
        if (await this.shouldExtract(d, () => cacheService.getGbp(d))) {
          toGbp.push(d);
        }
      }
      if (toGbp.length > 0) {
        const businessNames: Record<string, string> = {};
        for (const d of toGbp) {
          const si = await cacheService.getSiteInfo(d);
          businessNames[d] = si?.business_name || '';
        }
        const gbp = new GbpAnalyzer(toGbp, businessNames, this.location, this.mapsUrls);
        const freshGbp = await gbp.analyzeAllViaApi();
        for (const [d, data] of Object.entries(freshGbp)) {
          await cacheService.setGbp(d, data);
        }
      }
      this.emitStep('gbp-analysis', 'done', `${toGbp.length} extracted`);

      // Disconnect shared browser
      try { await browserService.disconnect(); } catch { /* ignore */ }

      sseService.emit(this.runId, {
        type: 'extraction_complete',
        data: { domain_count: this.domains.length },
      });
      sseService.close(this.runId);

      log.info(`Extraction complete for ${this.domains.length} domains`);

    } catch (err: any) {
      log.error(`Extraction failed: ${err.message}`);
      sseService.emit(this.runId, { type: 'pipeline_error', data: { error: err.message } });
      sseService.close(this.runId);
      throw err;
    }
  }
}
