import axios from 'axios';
import { Page } from 'playwright';
import { createModuleLogger } from '../../config/logger';

const log = createModuleLogger('TechnicalChecks');

export async function checkCustom404(domain: string, baseUrl?: string): Promise<boolean> {
  const base = baseUrl || `https://${domain}`;
  try {
    const testUrl = `${base}/seo-zero-404-test-xyz-page-does-not-exist`;
    const resp = await axios.get(testUrl, {
      validateStatus: () => true,
      timeout: 10000,
      maxRedirects: 5,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SEOBot/1.0)' },
    });
    const finalUrl: string = (resp.request as any)?.res?.responseUrl || testUrl;
    const isRedirectedToHome = finalUrl.replace(/\/$/, '') === base.replace(/\/$/, '');
    if (resp.status === 404) return true;
    if (isRedirectedToHome) return false;
    return false;
  } catch {
    return false;
  }
}

/**
 * Count unminified JS and CSS files on a page.
 * A file is considered unminified if its fetched content has many
 * long lines (>500 chars) — minified files are typically one or two lines.
 */
export async function countUnminifiedAssets(page: Page): Promise<number> {
  try {
    const urls: string[] = await page.evaluate(/* istanbul ignore next */ () => {
      /* eslint-disable @typescript-eslint/no-explicit-any */
      const d = (globalThis as any).document;
      const scripts = Array.from(d.querySelectorAll('script[src]'))
        .map((el) => (el as any).src as string)
        .filter((s: string) => s && !s.includes('google') && !s.includes('facebook') && !s.includes('analytics'));
      const styles = Array.from(d.querySelectorAll('link[rel="stylesheet"][href]'))
        .map((el) => (el as any).href as string)
        .filter((h: string) => h && !h.includes('fonts.googleapis') && !h.includes('cdn'));
      return [...scripts, ...styles].slice(0, 20);
    });

    let unminifiedCount = 0;
    for (const url of urls) {
      try {
        const resp = await axios.get(url, {
          timeout: 8000,
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SEOBot/1.0)' },
          responseType: 'text',
        });
        const text: string = resp.data || '';
        const lines = text.split('\n');
        const longLines = lines.filter((l) => l.length > 500).length;
        // If more than 5% of lines are long → unminified
        if (lines.length > 5 && longLines / lines.length < 0.1) {
          unminifiedCount++;
        }
      } catch { /* skip this file */ }
    }
    return unminifiedCount;
  } catch {
    return 0;
  }
}

/**
 * Calculate text-to-HTML ratio for the current page.
 * Returns ratio as a percentage (0–100).
 * Low ratio (<10%) = thin content warning.
 */
export async function getTextHtmlRatio(page: Page): Promise<number> {
  try {
    return await page.evaluate(() => {
      const d = (globalThis as any).document;
      const html: string = d.documentElement?.outerHTML || '';
      const text: string = d.body?.innerText || '';
      if (!html.length) return 0;
      return Math.round((text.length / html.length) * 100);
    });
  } catch {
    return 0;
  }
}

/**
 * Check if a URL contains underscores in its path segments.
 */
export function hasUnderscoreInPath(url: string): boolean {
  try {
    const pathname = new URL(url).pathname;
    // Ignore query strings and fragments; check path segments only
    const segments = pathname.split('/').filter(Boolean);
    return segments.some((seg) => seg.includes('_'));
  } catch {
    return false;
  }
}

export async function checkWrongSectionPages(domain: string, baseUrl?: string): Promise<string[]> {
  const base = baseUrl || `https://${domain}`;
  const wrongPages: string[] = [];
  try {
    const rssResp = await axios.get(`${base}/?feed=rss2`, {
      timeout: 10000,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SEOBot/1.0)' },
      validateStatus: (s) => s < 500,
    });
    if (rssResp.status !== 200) return wrongPages;

    const xml: string = rssResp.data;
    const linkRegex = /<item>[\s\S]*?<link>(.*?)<\/link>[\s\S]*?<\/item>/g;
    let match;
    const pageKeywords = ['contact', 'about', 'services', 'projects', 'portfolio', 'team', 'privacy', 'terms', 'gallery', 'faq'];
    while ((match = linkRegex.exec(xml)) !== null) {
      const postUrl = match[1].trim();
      try {
        const pathname = new URL(postUrl).pathname.toLowerCase();
        const hasBlogPath = ['/blog/', '/news/', '/posts/', '/articles/'].some(p => pathname.includes(p));
        const looksLikePage = pageKeywords.some(k => pathname.includes(k));
        if (!hasBlogPath && looksLikePage) {
          wrongPages.push(postUrl);
        }
      } catch { continue; }
    }
  } catch { /* ignore */ }
  return wrongPages;
}
