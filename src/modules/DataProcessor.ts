import { createModuleLogger } from '../config/logger';
import { parseMetric, formatNumber } from '../utils/parseMetric';
import {
  RawCompetitorEntry,
  ProcessedCompetitor,
  ProcessedData,
  ProcessedWebVitals,
  ProcessedDeviceVitals,
  ClassifiedVital,
  ClassifiedScore,
  MarketBaseline,
  OnPageResult,
  GbpResult,
} from '../types';

const log = createModuleLogger('DataProcessor');

export class DataProcessor {
  private rawData: RawCompetitorEntry[];
  private cleanData: ProcessedCompetitor[] = [];
  private marketAverages: MarketBaseline = { avg_authority: 0, avg_traffic: 0, avg_backlinks: 0 };

  constructor(rawData: RawCompetitorEntry[]) {
    this.rawData = rawData;
  }

  private parseVitalValue(metric: string, value: string | number | undefined): number {
    if (typeof value === 'number') return value;
    if (!value || value === 'N/A') return 0;

    const str = String(value).trim().toLowerCase();
    const match = str.match(/([\d.]+)/);
    if (!match) return 0;

    let num = parseFloat(match[1]);

    if (metric === 'tbt') {
      // TBT threshold is in ms; displayValue is "210 ms"
      if (str.includes(' s') && !str.includes('ms')) {
        num *= 1000;
      }
    } else {
      // FCP, LCP, Speed Index thresholds are in seconds
      if (str.includes('ms')) {
        num /= 1000;
      }
    }

    return num;
  }

  private classifyWebVital(metric: string, value: number): ClassifiedVital {
    if (!value) {
      return { value, rating: 'N/A', color: '#666' };
    }

    const thresholds: Record<string, { good: number; medium: number }> = {
      fcp: { good: 1.8, medium: 3.0 },
      lcp: { good: 2.5, medium: 4.0 },
      cls: { good: 0.1, medium: 0.25 },
      tbt: { good: 200, medium: 600 },
      speed_index: { good: 3.4, medium: 5.8 },
    };

    const t = thresholds[metric];
    if (!t) return { value, rating: 'N/A', color: '#666' };

    if (value <= t.good) return { value, rating: 'Good', color: '#0cce6b' };
    if (value <= t.medium) return { value, rating: 'Medium', color: '#ffa400' };
    return { value, rating: 'Low', color: '#ff4e42' };
  }

  private classifyPerformanceScore(score: number): ClassifiedScore {
    if (!score) return { value: 0, color: '#666' };
    if (score >= 90) return { value: score, color: '#0cce6b' };
    if (score >= 50) return { value: score, color: '#ffa400' };
    return { value: score, color: '#ff4e42' };
  }

  private processWebVitals(vitals: any): ProcessedWebVitals {
    if (!vitals || (!vitals.mobile && !vitals.desktop)) {
      return { mobile: {}, desktop: {} };
    }

    const result: any = {};
    for (const device of ['mobile', 'desktop']) {
      const data = vitals[device];
      if (!data) {
        result[device] = {};
        continue;
      }

      const score = data.score ?? 0;
      result[device] = {
        score: this.classifyPerformanceScore(score),
        fcp: this.classifyWebVital('fcp', this.parseVitalValue('fcp', data.fcp)),
        lcp: this.classifyWebVital('lcp', this.parseVitalValue('lcp', data.lcp)),
        cls: this.classifyWebVital('cls', this.parseVitalValue('cls', data.cls)),
        tbt: this.classifyWebVital('tbt', this.parseVitalValue('tbt', data.tbt)),
        speed_index: this.classifyWebVital('speed_index', this.parseVitalValue('speed_index', data.speed_index)),
      };
    }

    return result as ProcessedWebVitals;
  }

  private calculateSeoScore(data: ProcessedCompetitor): number {
    let score = 0;

    // Authority Score (max 3 pts)
    if (data.authority_score >= 40) score += 3;
    else if (data.authority_score >= 20) score += 2;
    else if (data.authority_score >= 10) score += 1;

    // Organic Traffic (max 2 pts)
    if (data.organic_traffic >= 1000) score += 2;
    else if (data.organic_traffic >= 100) score += 1;

    // Indexed Pages (max 1 pt)
    if (data.indexed_pages >= 50) score += 1;

    // Top 10 Keywords (max 2 pts)
    if (data.top_10_keywords_count >= 10) score += 2;
    else if (data.top_10_keywords_count >= 3) score += 1;

    // Schema (max 1 pt)
    const onpage = data.onpage as OnPageResult;
    if (onpage?.has_schema) score += 1;

    // Blog (max 1 pt)
    if (onpage?.blog_count > 0) score += 1;

    // GBP (max 2 pts)
    const gbp = data.gbp as GbpResult;
    if (gbp?.has_gbp) {
      if (gbp.review_count >= 20 && gbp.rating >= 4.0) score += 2;
      else if (gbp.review_count >= 5 || gbp.rating >= 3.5) score += 1;
    }

    return Math.min(score, 10);
  }

  private generateSeoStatus(seoScore: number): string {
    if (seoScore >= 8) return 'Strong';
    if (seoScore >= 5) return 'Average';
    if (seoScore >= 3) return 'Weak';
    return 'Poor';
  }

  /**
   * Health Score (0-100): measures technical correctness of the site.
   * Starts at 100 and deducts points for each issue found.
   */
  private calculateHealthScore(comp: ProcessedCompetitor): number {
    const op = comp.onpage as OnPageResult;
    if (!op || !op.pages_crawled) return 0;

    let score = 100;
    const pages = op.pages_crawled || 1;

    // Critical deductions
    if (!op.has_sitemap)                          score -= 15;
    if (op.robots_disallow_all)                   score -= 15;
    if (op.h1_missing_pages.length > 0)           score -= Math.min(op.h1_missing_pages.length / pages * 20, 15);
    if (op.missing_alt > 0)                       score -= Math.min(op.missing_alt / Math.max(op.total_images, 1) * 15, 10);
    if (!op.has_schema)                           score -= 10;
    if (op.noindex_pages.length > 0)              score -= Math.min(op.noindex_pages.length * 2, 8);
    if (op.unminified_js_css_count > 0)           score -= Math.min(op.unminified_js_css_count, 10);
    if (op.low_text_html_pages.length > 0)        score -= Math.min(op.low_text_html_pages.length * 2, 8);
    if (op.underscore_url_pages.length > 0)       score -= Math.min(op.underscore_url_pages.length, 5);
    if (!op.has_custom_404)                       score -= 3;
    if (op.canonical_missing_pages.length > 0)   score -= Math.min(op.canonical_missing_pages.length / pages * 10, 5);

    return Math.max(Math.round(score), 0);
  }

  private classifyImageRisk(onpage: OnPageResult | Record<string, never>): string {
    const op = onpage as OnPageResult;
    if (!op || !op.total_images) return 'No Images';

    const altRatio = op.total_images > 0 ? op.missing_alt / op.total_images : 0;
    if (altRatio > 0.5 || op.large_images > 5) return 'High Risk';
    if (altRatio > 0.2 || op.large_images > 2) return 'Medium Risk';
    return 'Low Risk';
  }

  private clean(): void {
    for (const entry of this.rawData) {
      const onpage = entry.onpage || {};
      const cleanRow: ProcessedCompetitor = {
        domain: entry.domain || 'Unknown',
        authority_score: parseMetric(entry.authority_score),
        organic_traffic: parseMetric(entry.organic_traffic),
        organic_traffic_display: '',
        organic_keywords: parseMetric(entry.organic_keywords),
        backlinks: parseMetric(entry.backlinks),
        indexed_pages: Number(entry.indexed_pages || 0),
        top_10_keywords_count: Number(entry.top_10_keywords_count || 0),
        top_keywords: entry.top_keywords || [],
        web_vitals: this.processWebVitals(entry.web_vitals),
        onpage,
        image_risk: this.classifyImageRisk(onpage),
        platform: entry.platform || 'Unknown',
        business_name: entry.business_name || '',
        location_target: entry.location_target || { count: 0, description: '' },
        gbp: entry.gbp || {},
        seo_score: 0,
        seo_status: '',
        seo_plugin: entry.seo_plugin || '',
        health_score: 0,
      };
      this.cleanData.push(cleanRow);
    }
  }

  private calculateAverages(): void {
    const count = this.cleanData.length;
    if (count === 0) {
      this.marketAverages = { avg_authority: 0, avg_traffic: 0, avg_backlinks: 0 };
      return;
    }

    this.marketAverages = {
      avg_authority: this.cleanData.reduce((s, r) => s + r.authority_score, 0) / count,
      avg_traffic: this.cleanData.reduce((s, r) => s + r.organic_traffic, 0) / count,
      avg_backlinks: this.cleanData.reduce((s, r) => s + r.backlinks, 0) / count,
    };
  }

  process(): ProcessedData {
    log.info('Cleaning data and calculating scores...');

    this.clean();
    this.calculateAverages();

    for (const comp of this.cleanData) {
      comp.seo_score = this.calculateSeoScore(comp);
      comp.seo_status = this.generateSeoStatus(comp.seo_score);
      comp.organic_traffic_display = formatNumber(comp.organic_traffic);
      comp.health_score = this.calculateHealthScore(comp);
    }

    log.info(`Market baselines: Auth=${this.marketAverages.avg_authority.toFixed(1)}, Traffic=${this.marketAverages.avg_traffic.toFixed(0)}, Backlinks=${this.marketAverages.avg_backlinks.toFixed(0)}`);

    return {
      competitors: this.cleanData,
      market_baseline: this.marketAverages,
    };
  }
}
