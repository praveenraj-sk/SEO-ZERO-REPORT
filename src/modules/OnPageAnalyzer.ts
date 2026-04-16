import { createModuleLogger } from '../config/logger';
import { browserService } from '../services/BrowserService';
import { OnPageResult } from '../types';
import { fetchSitemapData } from './onpage/SitemapChecker';
import { crawlPages } from './onpage/PageCrawler';
import { checkCustom404, checkWrongSectionPages, hasUnderscoreInPath } from './onpage/TechnicalChecks';

const log = createModuleLogger('OnPageAnalyzer');

const EMPTY_RESULT: OnPageResult = {
  total_images: 0, missing_alt: 0, large_images: 0,
  max_image_size_kb: 0, image_formats: [], has_schema: false,
  schema_types: [], blog_count: 0, pages_crawled: 0, crawl_mode: 'full_site',
  noindex_pages: [], has_custom_404: false, total_pages: 0, wrong_section_pages: [],
  page_meta: [], h1_missing_pages: [], h1_multiple_pages: [],
  canonical_missing_pages: [], canonical_mismatch_pages: [],
  has_sitemap: false, sitemap_url: '', has_robots_txt: false, robots_disallow_all: false,
  unminified_js_css_count: 0, low_text_html_pages: [], underscore_url_pages: [], health_score: 0,
};

function isBlogUrl(url: string): boolean {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    const blogPaths = ['/blog/', '/posts/', '/article/', '/articles/', '/news/', '/insights/', '/resources/'];
    if (!blogPaths.some(bp => pathname.includes(bp))) return false;
    const excludes = ['/category/', '/tag/', '/author/', '/page/'];
    if (excludes.some(ex => pathname.includes(ex))) return false;
    return pathname.split('/').filter(Boolean).length >= 2;
  } catch {
    return false;
  }
}

export class OnPageAnalyzer {
  private domains: string[];
  private onpageUrls: Record<string, string[]>;

  constructor(domains: string[], onpageUrls: Record<string, string[]> = {}) {
    this.domains = domains;
    this.onpageUrls = onpageUrls;
  }

  private async analyzeDomain(domain: string): Promise<OnPageResult> {
    const sitemapData = await fetchSitemapData(domain);

    let urlsToCrawl: string[];
    let crawl_mode: 'full_site' | 'specific';
    let blog_count: number;

    const specificUrls = this.onpageUrls[domain];
    if (specificUrls && specificUrls.length > 0) {
      urlsToCrawl = specificUrls;
      crawl_mode = 'specific';
      blog_count = specificUrls.filter(u => isBlogUrl(u)).length;
      log.info(`${domain}: using ${urlsToCrawl.length} user-specified URL(s)`);
    } else {
      const MAX_CRAWL_PAGES = 50;
      crawl_mode = 'full_site';
      blog_count = sitemapData.blogCount;
      const allUrls = sitemapData.pageUrls.length > 0 ? sitemapData.pageUrls : [sitemapData.baseUrl];

      // Priority sort: homepage first, then key pages, then deep/product/tag pages last
      const LOW_PRIORITY = /\/(product|tag|author|attachment)\//i;
      const HIGH_PRIORITY = /\/(about|contact|service|category|collection|blog|faq|pricing|team|location)\//i;
      const priorityScore = (url: string): number => {
        const path = new URL(url).pathname;
        if (path === '/' || path === '') return 0;                  // homepage
        if (HIGH_PRIORITY.test(path)) return 1;                    // key pages
        if ((path.match(/\//g) || []).length <= 2) return 2;       // short/top-level paths
        if (LOW_PRIORITY.test(path)) return 4;                     // products, tags last
        return 3;                                                   // everything else
      };
      const sortedUrls = [...allUrls].sort((a, b) => priorityScore(a) - priorityScore(b));
      urlsToCrawl = sortedUrls.slice(0, MAX_CRAWL_PAGES);
      log.info(`${domain}: crawling ${urlsToCrawl.length} pages from sitemap (${allUrls.length} total, capped at ${MAX_CRAWL_PAGES}, priority sorted)`);
    }

    const context = await browserService.getContext();
    const crawled = await crawlPages(context, urlsToCrawl);

    const [has_custom_404, wrong_section_pages] = await Promise.all([
      checkCustom404(domain, sitemapData.baseUrl),
      checkWrongSectionPages(domain, sitemapData.baseUrl),
    ]);

    log.info(`${domain} TOTAL: ${urlsToCrawl.length} pages, ${crawled.total_images} imgs, ${crawled.missing_alt} no-alt, schema: ${crawled.schema_types.join(', ')}, noindex: ${crawled.noindex_pages.length}, custom404: ${has_custom_404}`);

    // Detect underscore URLs from the sitemap list
    const underscore_url_pages = sitemapData.pageUrls.filter(u => hasUnderscoreInPath(u));

    const result: OnPageResult = {
      ...crawled,
      blog_count,
      crawl_mode,
      has_custom_404,
      wrong_section_pages,
      total_pages: sitemapData.pageUrls.length,
      has_sitemap: sitemapData.hasSitemap,
      sitemap_url: sitemapData.sitemapUrl,
      has_robots_txt: sitemapData.hasRobotsTxt,
      robots_disallow_all: sitemapData.robotsDisallowAll,
      underscore_url_pages,
      // unminified_js_css_count and low_text_html_pages are populated during crawlPages
      unminified_js_css_count: crawled.unminified_js_css_count ?? 0,
      low_text_html_pages: crawled.low_text_html_pages ?? [],
      health_score: 0, // calculated by DataProcessor after all checks are done
    };
    return result;
  }

  async analyzeAll(): Promise<Record<string, OnPageResult>> {
    const results: Record<string, OnPageResult> = {};
    try {
      for (const domain of this.domains) {
        log.info(`Analyzing On-Page SEO: ${domain}`);
        results[domain] = await this.analyzeDomain(domain);
      }
    } catch (err: any) {
      log.error(`Browser connection error: ${err.message}`);
      for (const domain of this.domains) {
        if (!(domain in results)) results[domain] = { ...EMPTY_RESULT };
      }
    }
    return results;
  }
}
