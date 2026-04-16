import axios from 'axios';
import { createModuleLogger } from '../config/logger';
import { PAGESPEED_API_KEY } from '../config/settings';
import { DeviceVitals, WebVitalsResult } from '../types';

const log = createModuleLogger('WebVitals');

const API_URL = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';

export class WebVitals {
  private domains: string[];

  constructor(domains: string[]) {
    this.domains = domains;
  }

  // Resolve which URL variant actually responds (bare domain or www).
  // Stored per domain so mobile + desktop use the same URL.
  private async resolveUrl(domain: string): Promise<string> {
    try {
      await axios.head(`https://${domain}`, {
        timeout: 8000,
        maxRedirects: 5,
        validateStatus: (s) => s < 500,
      });
      return `https://${domain}`;
    } catch {
      log.info(`${domain}: bare domain unreachable, falling back to www.${domain}`);
      return `https://www.${domain}`;
    }
  }

  private async getVitals(url: string, strategy: string = 'mobile'): Promise<DeviceVitals> {
    try {
      const resp = await axios.get(API_URL, {
        params: { url, strategy, key: PAGESPEED_API_KEY },
        timeout: 120000,
      });

      const data = resp.data;
      const lighthouse = data.lighthouseResult || {};
      const categories = lighthouse.categories || {};
      const audits = lighthouse.audits || {};

      return {
        score: Math.round((categories.performance?.score ?? 0) * 100),
        fcp: audits['first-contentful-paint']?.displayValue ?? 'N/A',
        lcp: audits['largest-contentful-paint']?.displayValue ?? 'N/A',
        cls: audits['cumulative-layout-shift']?.displayValue ?? 'N/A',
        tbt: audits['total-blocking-time']?.displayValue ?? 'N/A',
        speed_index: audits['speed-index']?.displayValue ?? 'N/A',
      };
    } catch (err: any) {
      log.error(`Error fetching ${strategy} vitals for ${url}: ${err.message}`);
      return { score: 0, fcp: 'N/A', lcp: 'N/A', cls: 'N/A', tbt: 'N/A', speed_index: 'N/A' };
    }
  }

  async analyze(domain: string): Promise<WebVitalsResult> {
    const url = await this.resolveUrl(domain);
    log.info(`Fetching mobile vitals for ${domain} (${url})...`);
    const mobile = await this.getVitals(url, 'mobile');
    log.info(`Fetching desktop vitals for ${domain} (${url})...`);
    const desktop = await this.getVitals(url, 'desktop');
    return { mobile, desktop };
  }

  async analyzeAll(): Promise<Record<string, WebVitalsResult>> {
    const results: Record<string, WebVitalsResult> = {};
    for (const domain of this.domains) {
      log.info(`Analyzing Core Web Vitals: ${domain}`);
      results[domain] = await this.analyze(domain);
      log.info(`  Mobile: ${results[domain].mobile.score}/100 | Desktop: ${results[domain].desktop.score}/100`);
    }
    return results;
  }
}
