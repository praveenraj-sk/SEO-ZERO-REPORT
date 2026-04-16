import axios from 'axios';
import { Page } from 'playwright';
import { createModuleLogger } from '../config/logger';
import { SERPAPI_KEY } from '../config/settings';
import { browserService } from '../services/BrowserService';
import { randomDelay } from '../utils/delay';

const log = createModuleLogger('PageIndexer');

export class PageIndexer {
  private domains: string[];

  constructor(domains: string[]) {
    this.domains = domains;
  }

  // ─── SerpAPI Method (default) ───

  private async getIndexedPagesSerpapi(domain: string): Promise<number> {
    try {
      const resp = await axios.get('https://serpapi.com/search', {
        params: {
          engine: 'google',
          q: `site:${domain}`,
          api_key: SERPAPI_KEY,
          num: 10,
          filter: 0,
        },
        timeout: 30000,
      });

      const data = resp.data;
      const searchInfo = data.search_information || {};
      const total = searchInfo.total_results || 0;
      if (total > 0) return total;

      const organic = data.organic_results || [];
      return organic.length || 0;
    } catch (err: any) {
      log.error(`SerpAPI error for ${domain}: ${err.message}`);
      return 0;
    }
  }

  async countAllSerpapi(): Promise<Record<string, number>> {
    const results: Record<string, number> = {};
    for (const domain of this.domains) {
      const count = await this.getIndexedPagesSerpapi(domain);
      results[domain] = count;
      log.info(`${domain}: ${count} indexed pages`);
    }
    return results;
  }

  // ─── Browser Method (fallback) ───

  private async isCaptcha(page: Page): Promise<boolean> {
    const selectors = [
      'form#captcha-form', 'div#recaptcha', "iframe[src*='recaptcha']",
      'div.g-recaptcha', 'textarea#g-recaptcha-response',
    ];
    for (const sel of selectors) {
      if (await page.locator(sel).count() > 0) return true;
    }
    try {
      const bodyText = await page.locator('body').innerText({ timeout: 3000 });
      if (bodyText.toLowerCase().includes('unusual traffic') || bodyText.toLowerCase().includes('not a robot')) {
        return true;
      }
    } catch { /* ignore */ }
    return false;
  }

  private async waitForCaptchaSolve(page: Page, domain: string, maxWaitSec = 120): Promise<boolean> {
    log.warn(`CAPTCHA detected for ${domain}! Please solve it in the Chrome window...`);
    let waited = 0;
    const interval = 3;
    while (waited < maxWaitSec) {
      await page.waitForTimeout(interval * 1000);
      waited += interval;
      if (!(await this.isCaptcha(page))) {
        log.info('CAPTCHA solved! Continuing...');
        await page.waitForTimeout(2000);
        return true;
      }
    }
    log.error(`CAPTCHA not solved within ${maxWaitSec}s, skipping ${domain}`);
    return false;
  }

  private async getIndexedPagesBrowser(page: Page, domain: string): Promise<number> {
    try {
      await page.goto(`https://www.google.com/search?q=site:${domain}&filter=0`, { waitUntil: 'domcontentloaded' });
      await randomDelay(3000, 6000);

      if (await this.isCaptcha(page)) {
        if (!(await this.waitForCaptchaSolve(page, domain))) return 0;
      }

      const resultStats = page.locator('#result-stats');
      if (await resultStats.count() === 0) return 0;

      const statsText = await resultStats.innerText({ timeout: 3000 });
      if (statsText.toLowerCase().includes('did not match')) return 0;

      const match = statsText.match(/([\d,]+) result/);
      if (!match) return 0;

      return parseInt(match[1].replace(/,/g, ''));
    } catch (err: any) {
      log.error(`Error getting indexed pages for ${domain}: ${err.message}`);
      return 0;
    }
  }

  async countAllBrowser(): Promise<Record<string, number>> {
    const results: Record<string, number> = {};
    try {
      const context = await browserService.getContext();
      const page = await context.newPage();

      for (const domain of this.domains) {
        results[domain] = await this.getIndexedPagesBrowser(page, domain);
        log.info(`${domain}: ${results[domain]} indexed pages`);
        await randomDelay(5000, 9000);
      }

      await page.close();
    } catch (err: any) {
      log.error(`Browser connection error: ${err.message}`);
      for (const domain of this.domains) {
        if (!(domain in results)) results[domain] = 0;
      }
    }
    return results;
  }

  // ─── Default: SerpAPI ───

  async countAll(): Promise<Record<string, number>> {
    return this.countAllSerpapi();
  }
}
