import { BrowserContext, Page } from 'playwright';
import { createModuleLogger } from '../config/logger';
import { browserService } from '../services/BrowserService';
import { getUrlVariations } from '../utils/urlHelper';

const log = createModuleLogger('PlatformDetector');

const SIGNATURES: Record<string, string[]> = {
  WordPress: [
    'meta[name="generator"][content*="WordPress"]',
    'link[href*="wp-content"]', 'link[href*="wp-includes"]',
    'script[src*="wp-content"]', 'script[src*="wp-includes"]',
  ],
  Wix: [
    'meta[name="generator"][content*="Wix"]',
    'link[href*="static.wixstatic.com"]', 'script[src*="static.parastorage.com"]',
  ],
  Shopify: [
    'meta[name="generator"][content*="Shopify"]',
    'link[href*="cdn.shopify.com"]', 'script[src*="cdn.shopify.com"]',
  ],
  Squarespace: [
    'meta[name="generator"][content*="Squarespace"]',
    'link[href*="static1.squarespace.com"]', 'script[src*="static.squarespace.com"]',
  ],
  Webflow: [
    'meta[name="generator"][content*="Webflow"]',
    'html[data-wf-site]', 'script[src*="webflow.com"]',
  ],
  GoDaddy: [
    'meta[name="generator"][content*="GoDaddy"]', 'script[src*="godaddy.com"]',
  ],
  Blogger: [
    'meta[name="generator"][content*="Blogger"]',
    'link[href*="www.blogger.com"]', 'script[src*="www.blogger.com"]',
    'link[href*="blogspot.com"]',
  ],
  Weebly: [
    'meta[name="generator"][content*="Weebly"]',
    'link[href*="editmysite.com"]', 'script[src*="editmysite.com"]',
  ],
  HubSpot: [
    'meta[name="generator"][content*="HubSpot"]',
    'script[src*="js.hs-scripts.com"]', 'script[src*="js.hsforms.net"]',
  ],
  Duda: [
    'meta[name="generator"][content*="Duda"]',
    'link[href*="cdn-cms-s.f.sv.us"]', 'script[src*="cdn-cms-s.f.sv.us"]',
  ],
  'Zoho Sites': [
    'meta[name="generator"][content*="Zoho"]',
    'link[href*="zsiteimages.com"]', 'script[src*="zsiteimages.com"]',
  ],
  Joomla: ['meta[name="generator"][content*="Joomla"]'],
  Drupal: ['meta[name="generator"][content*="Drupal"]', 'script[src*="/sites/default/files"]'],
};

export class PlatformDetector {
  private domains: string[];

  constructor(domains: string[]) {
    this.domains = domains;
  }

  private async detectPlatform(context: BrowserContext, domain: string): Promise<string> {
    let page: Page | null = null;
    let loaded = false;

    for (const tryUrl of getUrlVariations(domain)) {
      try {
        if (page) await page.close();
        page = await context.newPage();
        await page.goto(tryUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await page.waitForTimeout(2000);
        if (!page.url().includes('chrome-error')) { loaded = true; break; }
      } catch { continue; }
    }

    if (!page || !loaded) {
      if (page) await page.close();
      return 'Unknown';
    }

    try {
      // Step 1: Check DOM selectors (most reliable)
      for (const [platform, selectors] of Object.entries(SIGNATURES)) {
        for (const selector of selectors) {
          try {
            if (await page.locator(selector).count() > 0) {
              await page.close();
              return platform;
            }
          } catch { continue; }
        }
      }

      // Step 2: Fallback — check full page source for platform fingerprints
      const html = (await page.content()).toLowerCase();
      await page.close();

      if (html.includes('wp-content') || html.includes('wp-json') || html.includes('wp-includes') || html.includes('elementor')) {
        return 'WordPress';
      }
      if (html.includes('wixstatic.com') || html.includes('parastorage.com')) return 'Wix';
      if (html.includes('cdn.shopify.com') || html.includes('myshopify.com')) return 'Shopify';
      if (html.includes('squarespace.com')) return 'Squarespace';
      if (html.includes('webflow.com')) return 'Webflow';
      if (html.includes('blogger.com') || html.includes('blogspot.com')) return 'Blogger';
      if (html.includes('editmysite.com')) return 'Weebly';
      if (html.includes('js.hs-scripts.com') || html.includes('js.hsforms.net')) return 'HubSpot';
      if (html.includes('cdn-cms-s.f.sv.us')) return 'Duda';
      if (html.includes('zsiteimages.com')) return 'Zoho Sites';
      if (html.includes('godaddy.com/website-builder') || html.includes('img1.wsimg.com')) return 'GoDaddy';

      return 'Custom / Unknown';
    } catch {
      if (page) await page.close();
      return 'Unknown';
    }
  }

  async detectAll(): Promise<Record<string, string>> {
    const results: Record<string, string> = {};
    try {
      const context = await browserService.getContext();

      for (const domain of this.domains) {
        log.info(`Detecting platform: ${domain}`);
        results[domain] = await this.detectPlatform(context, domain);
        log.info(`  ${domain}: ${results[domain]}`);
      }
    } catch (err: any) {
      log.error(`Platform detection error: ${err.message}`);
      for (const domain of this.domains) {
        if (!(domain in results)) results[domain] = 'Unknown';
      }
    }
    return results;
  }
}
