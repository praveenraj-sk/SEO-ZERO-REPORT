import axios from 'axios';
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
