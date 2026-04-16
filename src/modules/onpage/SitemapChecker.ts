import axios from 'axios';
import { createModuleLogger } from '../../config/logger';

const log = createModuleLogger('SitemapChecker');

export interface SitemapResult {
  pageUrls: string[];
  blogCount: number;
  hasSitemap: boolean;
  sitemapUrl: string;
  hasRobotsTxt: boolean;
  robotsDisallowAll: boolean;
  baseUrl: string; // resolved base: https://domain.com or https://www.domain.com
}

function isBlogUrl(url: string): boolean {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    const blogPaths = ['/blog/', '/posts/', '/article/', '/articles/', '/news/', '/insights/', '/resources/'];
    if (!blogPaths.some(bp => pathname.includes(bp))) return false;
    const excludes = ['/category/', '/tag/', '/author/', '/page/'];
    if (excludes.some(ex => pathname.includes(ex))) return false;
    const segments = pathname.split('/').filter(Boolean);
    return segments.length >= 2;
  } catch {
    return false;
  }
}

function extractLocTags(xml: string): string[] {
  const urls: string[] = [];
  const regex = /<loc>(.*?)<\/loc>/g;
  let match;
  while ((match = regex.exec(xml)) !== null) {
    urls.push(match[1]);
  }
  return urls;
}

async function resolveBaseUrl(domain: string): Promise<string> {
  try {
    await axios.head(`https://${domain}`, { timeout: 8000, maxRedirects: 5, validateStatus: s => s < 500 });
    return `https://${domain}`;
  } catch {
    log.info(`${domain}: bare domain unreachable for sitemap, using www.${domain}`);
    return `https://www.${domain}`;
  }
}

export async function fetchSitemapData(domain: string): Promise<SitemapResult> {
  let allUrls: string[] = [];
  let hasRobotsTxt = false;
  let robotsDisallowAll = false;
  let baseUrl = `https://${domain}`;

  try {
    baseUrl = await resolveBaseUrl(domain);
    const sitemapCandidates: string[] = [`${baseUrl}/sitemap.xml`];

    try {
      const robotsResp = await axios.get(`${baseUrl}/robots.txt`, { timeout: 10000 });
      hasRobotsTxt = true;
      const robotsBody: string = robotsResp.data || '';
      robotsDisallowAll = /^\s*Disallow:\s*\/\s*$/m.test(robotsBody);
      // Collect ALL Sitemap: lines (robots.txt can have multiple)
      const sitemapMatches = [...robotsBody.matchAll(/^Sitemap:\s*(.+)$/gim)];
      for (const m of sitemapMatches) {
        const url = m[1].trim();
        if (!sitemapCandidates.includes(url)) sitemapCandidates.unshift(url); // prefer robots.txt URLs
      }
    } catch { /* use default */ }

    // Try each candidate in order until one succeeds
    let sitemapUrl = sitemapCandidates[0];
    let sitemapResp: any = null;
    for (const candidate of sitemapCandidates) {
      try {
        sitemapResp = await axios.get(candidate, { timeout: 10000 });
        sitemapUrl = candidate;
        break;
      } catch { continue; }
    }
    if (!sitemapResp) throw new Error('No working sitemap URL found');

    const xml = sitemapResp.data;
    if (xml.includes('<sitemapindex')) {
      // Sitemap index — fetch all sub-sitemaps
      const subUrls = extractLocTags(xml);
      for (const subUrl of subUrls) {
        try {
          const subResp = await axios.get(subUrl, { timeout: 10000 });
          allUrls.push(...extractLocTags(subResp.data));
        } catch { continue; }
      }
    } else {
      allUrls = extractLocTags(xml);
    }

    const blogCount = allUrls.filter(u => isBlogUrl(u)).length;
    log.info(`Sitemap for ${domain}: ${allUrls.length} total URLs, ${blogCount} blog posts`);
    return { pageUrls: allUrls, blogCount, hasSitemap: true, sitemapUrl, hasRobotsTxt, robotsDisallowAll, baseUrl };

  } catch (err: any) {
    log.warn(`Could not fetch sitemap for ${domain}: ${err.message}`);
    return { pageUrls: [], blogCount: 0, hasSitemap: false, sitemapUrl: '', hasRobotsTxt, robotsDisallowAll, baseUrl };
  }
}
