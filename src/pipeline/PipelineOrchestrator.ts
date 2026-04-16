import { v4 as uuidv4 } from 'uuid';
import { createModuleLogger } from '../config/logger';
import { sseService } from '../services/SseService';
import { reportStore } from '../services/ReportStore';
import { browserService } from '../services/BrowserService';
import { cacheService } from '../services/CacheService';
import { BusinessData, PipelineStep, RawCompetitorEntry, SeoMetrics, WebVitalsResult, OnPageResult, SiteInfoResult, GbpResult } from '../types';
import { cleanDomain } from '../utils/urlHelper';

import { PageIndexer } from '../modules/PageIndexer';
import { SerpApiSeoExtractor } from '../modules/SerpApiSeoExtractor';
import { WebVitals } from '../modules/WebVitals';
import { OnPageAnalyzer } from '../modules/OnPageAnalyzer';
import { PlatformDetector } from '../modules/PlatformDetector';
import { SiteInfoDetector } from '../modules/SiteInfoDetector';
import { GbpAnalyzer } from '../modules/GbpAnalyzer';
import { DataProcessor } from '../modules/DataProcessor';
import { InsightEngine } from '../modules/InsightEngine';
import { ReportGenerator } from '../modules/ReportGenerator';
import { getDummyProcessedData, getDummyInsights } from '../modules/DummyProvider';

const log = createModuleLogger('Pipeline');

const STEPS: { id: string; label: string }[] = [
  { id: 'page-indexing', label: 'Counting Indexed Pages' },
  { id: 'seo-extraction', label: 'Extracting SEO Metrics (Semrush)' },
  { id: 'web-vitals', label: 'Analyzing Core Web Vitals' },
  { id: 'onpage-analysis', label: 'On-Page SEO Analysis' },
  { id: 'platform-detection', label: 'Detecting Website Platforms' },
  { id: 'site-info', label: 'Detecting Business Info' },
  { id: 'gbp-analysis', label: 'Google Business Profile Analysis' },
  { id: 'data-processing', label: 'Processing & Scoring Data' },
  { id: 'insight-generation', label: 'Generating Insights' },
  { id: 'report-rendering', label: 'Rendering Report' },
];

export class PipelineOrchestrator {
  private runId: string;
  private businessData: BusinessData;

  constructor(runId: string, businessData: BusinessData) {
    this.runId = runId;
    this.businessData = businessData;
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

  async runDummy(): Promise<string> {
    log.info('Running dummy pipeline...');
    this.emitAllPending();

    for (const step of STEPS) {
      this.emitStep(step.id, 'running');
      await new Promise((r) => setTimeout(r, 200));
      this.emitStep(step.id, 'done');
    }

    const processedData = getDummyProcessedData(this.businessData);
    const insights = getDummyInsights(processedData, this.businessData);
    const reportGen = new ReportGenerator(this.businessData, processedData, insights);
    const reportHtml = reportGen.renderHtml();

    const reportId = uuidv4();
    reportStore.set(reportId, reportHtml);

    sseService.emit(this.runId, { type: 'pipeline_complete', data: { report_id: reportId } });
    sseService.close(this.runId);

    log.info(`Dummy pipeline complete. Report ID: ${reportId}`);
    return reportId;
  }

  async run(): Promise<string> {
    log.info(`Starting pipeline for: ${this.businessData.business_name}`);
    this.emitAllPending();

    // Include client website in the analysis
    const competitors = [...this.businessData.competitors];
    const clientWebsite = this.businessData.website;
    if (clientWebsite) {
      const cleaned = cleanDomain(clientWebsite);
      if (!competitors.includes(cleaned)) {
        competitors.unshift(cleaned);
      }
    }

    log.info(`Domains to analyze: ${competitors.join(', ')}`);

    try {
      // Step 1: Indexed Pages
      this.emitStep('page-indexing', 'running');
      const cachedIndexed: Record<string, number> = {};
      const uncachedForIndexing: string[] = [];
      for (const d of competitors) {
        const cached = await cacheService.getIndexedPages(d);
        if (cached !== null) {
          cachedIndexed[d] = cached;
        } else {
          uncachedForIndexing.push(d);
        }
      }
      let indexedPages: Record<string, number> = { ...cachedIndexed };
      if (uncachedForIndexing.length > 0) {
        const indexer = new PageIndexer(uncachedForIndexing);
        const freshIndexed = await indexer.countAll();
        indexedPages = { ...indexedPages, ...freshIndexed };
        for (const [d, count] of Object.entries(freshIndexed)) {
          await cacheService.setIndexedPages(d, count);
        }
      }
      this.emitStep('page-indexing', 'done', `${Object.keys(indexedPages).length} domains counted`);

      // Step 2: SEO Extraction (Semrush)
      this.emitStep('seo-extraction', 'running');
      const cachedSeo: SeoMetrics[] = [];
      const uncachedForSeo: string[] = [];
      for (const d of competitors) {
        const cached = await cacheService.getSeoMetrics(d);
        if (cached !== null) {
          cachedSeo.push(cached);
        } else {
          uncachedForSeo.push(d);
        }
      }
      let rawSeoData: SeoMetrics[] = [...cachedSeo];
      if (uncachedForSeo.length > 0) {
        const extractor = new SerpApiSeoExtractor(this.businessData.service, this.businessData.location);
        const freshSeo = await extractor.extractAll(uncachedForSeo);
        rawSeoData = [...rawSeoData, ...freshSeo];
        for (const entry of freshSeo) {
          await cacheService.setSeoMetrics(entry.domain, entry);
        }
      }
      this.emitStep('seo-extraction', 'done', `${rawSeoData.length} domains extracted`);

      // Step 3: Web Vitals
      this.emitStep('web-vitals', 'running');
      const cachedVitals: Record<string, WebVitalsResult> = {};
      const uncachedForVitals: string[] = [];
      for (const d of competitors) {
        const cached = await cacheService.getWebVitals(d);
        if (cached !== null) {
          cachedVitals[d] = cached;
        } else {
          uncachedForVitals.push(d);
        }
      }
      let webVitals: Record<string, WebVitalsResult> = { ...cachedVitals };
      if (uncachedForVitals.length > 0) {
        const vitalsAnalyzer = new WebVitals(uncachedForVitals);
        const freshVitals = await vitalsAnalyzer.analyzeAll();
        webVitals = { ...webVitals, ...freshVitals };
        for (const [d, data] of Object.entries(freshVitals)) {
          await cacheService.setWebVitals(d, data);
        }
      }
      this.emitStep('web-vitals', 'done');

      // Step 4: On-Page Analysis
      this.emitStep('onpage-analysis', 'running');
      const cachedOnpage: Record<string, OnPageResult> = {};
      const uncachedForOnpage: string[] = [];
      for (const d of competitors) {
        const cached = await cacheService.getOnPage(d);
        if (cached !== null) {
          cachedOnpage[d] = cached;
        } else {
          uncachedForOnpage.push(d);
        }
      }
      let onpageData: Record<string, OnPageResult> = { ...cachedOnpage };
      if (uncachedForOnpage.length > 0) {
        const onpage = new OnPageAnalyzer(uncachedForOnpage);
        const freshOnpage = await onpage.analyzeAll();
        onpageData = { ...onpageData, ...freshOnpage };
        for (const [d, data] of Object.entries(freshOnpage)) {
          await cacheService.setOnPage(d, data);
        }
      }
      this.emitStep('onpage-analysis', 'done');

      // Step 5: Platform Detection
      this.emitStep('platform-detection', 'running');
      const cachedPlatforms: Record<string, string> = {};
      const uncachedForPlatforms: string[] = [];
      for (const d of competitors) {
        const cached = await cacheService.getPlatform(d);
        if (cached !== null) {
          cachedPlatforms[d] = cached;
        } else {
          uncachedForPlatforms.push(d);
        }
      }
      let platforms: Record<string, string> = { ...cachedPlatforms };
      if (uncachedForPlatforms.length > 0) {
        const platformDetector = new PlatformDetector(uncachedForPlatforms);
        const freshPlatforms = await platformDetector.detectAll();
        platforms = { ...platforms, ...freshPlatforms };
        for (const [d, platform] of Object.entries(freshPlatforms)) {
          await cacheService.setPlatform(d, platform);
        }
      }
      this.emitStep('platform-detection', 'done');

      // Step 6: Site Info
      this.emitStep('site-info', 'running');
      const cachedSiteInfo: Record<string, SiteInfoResult> = {};
      const uncachedForSiteInfo: string[] = [];
      for (const d of competitors) {
        const cached = await cacheService.getSiteInfo(d);
        if (cached !== null) {
          cachedSiteInfo[d] = cached;
        } else {
          uncachedForSiteInfo.push(d);
        }
      }
      let siteInfoData: Record<string, SiteInfoResult> = { ...cachedSiteInfo };
      if (uncachedForSiteInfo.length > 0) {
        const siteInfo = new SiteInfoDetector(uncachedForSiteInfo, this.businessData.location);
        const freshSiteInfo = await siteInfo.detectAll();
        siteInfoData = { ...siteInfoData, ...freshSiteInfo };
        for (const [d, data] of Object.entries(freshSiteInfo)) {
          await cacheService.setSiteInfo(d, data);
        }
      }
      this.emitStep('site-info', 'done');

      // Step 7: GBP Analysis
      this.emitStep('gbp-analysis', 'running');
      const cachedGbp: Record<string, GbpResult> = {};
      const uncachedForGbp: string[] = [];
      for (const d of competitors) {
        const cached = await cacheService.getGbp(d);
        if (cached !== null) {
          cachedGbp[d] = cached;
        } else {
          uncachedForGbp.push(d);
        }
      }
      let gbpData: Record<string, GbpResult> = { ...cachedGbp };
      if (uncachedForGbp.length > 0) {
        const businessNames: Record<string, string> = {};
        for (const d of uncachedForGbp) {
          businessNames[d] = siteInfoData[d]?.business_name || '';
        }
        const gbp = new GbpAnalyzer(uncachedForGbp, businessNames, this.businessData.location);
        const freshGbp = await gbp.analyzeAllViaApi();
        gbpData = { ...gbpData, ...freshGbp };
        for (const [d, data] of Object.entries(freshGbp)) {
          await cacheService.setGbp(d, data);
        }
      }
      this.emitStep('gbp-analysis', 'done');

      // Merge all data
      const mergedData: RawCompetitorEntry[] = rawSeoData.map((entry) => ({
        ...entry,
        indexed_pages: indexedPages[entry.domain] || 0,
        web_vitals: webVitals[entry.domain] || {},
        onpage: onpageData[entry.domain] || {},
        platform: platforms[entry.domain] || 'Unknown',
        business_name: siteInfoData[entry.domain]?.business_name || entry.domain.split('.')[0],
        location_target: siteInfoData[entry.domain]?.location_target || { count: 0, description: '' },
        gbp: gbpData[entry.domain] || {},
        seo_plugin: siteInfoData[entry.domain]?.seo_plugin || '',
      }));

      // Step 8: Data Processing
      this.emitStep('data-processing', 'running');
      const processor = new DataProcessor(mergedData);
      const processedData = processor.process();
      this.emitStep('data-processing', 'done');

      // Step 9: Insight Generation
      this.emitStep('insight-generation', 'running');
      const insightEngine = new InsightEngine(processedData, this.businessData.website);
      const insights = insightEngine.generate();
      this.emitStep('insight-generation', 'done');

      // Step 10: Report Rendering
      this.emitStep('report-rendering', 'running');
      const reportGen = new ReportGenerator(this.businessData, processedData, insights);
      const reportHtml = reportGen.renderHtml();

      const reportId = uuidv4();
      reportStore.set(reportId, reportHtml);
      this.emitStep('report-rendering', 'done');

      // Disconnect shared browser
      try { await browserService.disconnect(); } catch { /* ignore */ }

      sseService.emit(this.runId, { type: 'pipeline_complete', data: { report_id: reportId } });
      sseService.close(this.runId);

      log.info(`Pipeline complete. Report ID: ${reportId}`);
      return reportId;

    } catch (err: any) {
      log.error(`Pipeline failed: ${err.message}`);
      sseService.emit(this.runId, { type: 'pipeline_error', data: { error: err.message } });
      sseService.close(this.runId);
      throw err;
    }
  }
}
