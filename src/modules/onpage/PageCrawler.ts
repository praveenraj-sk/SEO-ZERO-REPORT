import { BrowserContext, Response as PwResponse } from 'playwright';
import axios from 'axios';
import { createModuleLogger } from '../../config/logger';
import { OnPageResult } from '../../types';
import { countUnminifiedAssets, getTextHtmlRatio } from './TechnicalChecks';

const log = createModuleLogger('PageCrawler');

function extractSchemaTypes(data: any, schemaTypes: string[]): void {
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    if ('@graph' in data) {
      for (const item of data['@graph']) {
        extractSchemaTypes(item, schemaTypes);
      }
    } else if ('@type' in data) {
      const t = data['@type'];
      if (Array.isArray(t)) schemaTypes.push(...t);
      else schemaTypes.push(t);
    }
  } else if (Array.isArray(data)) {
    for (const item of data) {
      extractSchemaTypes(item, schemaTypes);
    }
  }
}

function isNetworkError(msg: string): boolean {
  return msg.includes('ERR_INTERNET_DISCONNECTED')
    || msg.includes('ERR_NETWORK_CHANGED')
    || msg.includes('ERR_NAME_NOT_RESOLVED')
    || msg.includes('ERR_CONNECTION_REFUSED');
}

async function waitForNetwork(maxWaitSec = 120): Promise<boolean> {
  log.warn(`Network down. Waiting up to ${maxWaitSec}s for reconnection...`);
  let waited = 0;
  while (waited < maxWaitSec) {
    await new Promise(r => setTimeout(r, 10000));
    waited += 10;
    try {
      await axios.get('https://www.google.com', { timeout: 5000 });
      log.info(`Network is back after ${waited}s`);
      return true;
    } catch {
      log.info(`Still waiting for network (${waited}s/${maxWaitSec}s)`);
    }
  }
  log.error(`Network not recovered after ${maxWaitSec}s`);
  return false;
}

export interface CrawlOptions {
  noindex_pages: string[];
  page_meta: OnPageResult['page_meta'];
  h1_missing_pages: string[];
  h1_multiple_pages: { url: string; count: number }[];
  canonical_missing_pages: string[];
  canonical_mismatch_pages: { url: string; canonical: string }[];
  total_images: number;
  missing_alt: number;
  large_images: number;
  max_image_size_kb: number;
  image_formats: string[];
  schema_types: string[];
  has_schema: boolean;
  pages_crawled: number;
  unminified_js_css_count: number;
  low_text_html_pages: string[];
}

export async function crawlPages(
  context: BrowserContext,
  urlsToCrawl: string[]
): Promise<CrawlOptions> {
  const result: CrawlOptions = {
    noindex_pages: [],
    page_meta: [],
    h1_missing_pages: [],
    h1_multiple_pages: [],
    canonical_missing_pages: [],
    canonical_mismatch_pages: [],
    total_images: 0,
    missing_alt: 0,
    large_images: 0,
    max_image_size_kb: 0,
    image_formats: [],
    schema_types: [],
    has_schema: false,
    pages_crawled: 0,
    unminified_js_css_count: 0,
    low_text_html_pages: [],
  };

  const page = await context.newPage();
  const imageSizes = new Map<string, number>();
  const imageFormatsFromHeaders = new Map<string, string>();

  page.on('response', (response: PwResponse) => {
    const contentType = response.headers()['content-type'] || '';
    if (contentType.startsWith('image/')) {
      const url = response.url();
      const raw = contentType.split('/')[1]?.split(';')[0]?.trim();
      const fmt = raw === 'jpeg' ? 'jpg' : raw;
      const TRACKED = ['jpg', 'png', 'webp', 'avif'];
      if (fmt && TRACKED.includes(fmt)) imageFormatsFromHeaders.set(url, fmt);
      const size = parseInt(response.headers()['content-length'] || '0');
      if (size > 0) imageSizes.set(url, Math.floor(size / 1024));
    }
  });

  let totalImages = 0;
  let totalMissingAlt = 0;
  let totalLargeImages = 0;
  let globalMaxSize = 0;
  const allFormats = new Set<string>();
  const allSchemaTypes = new Set<string>();
  let pagesWithSchema = 0;
  let errorCount = 0;

  for (let i = 0; i < urlsToCrawl.length; i++) {
    const url = urlsToCrawl[i];

    try {
      imageSizes.clear();
      imageFormatsFromHeaders.clear();

      await page.goto(url, { waitUntil: 'load', timeout: 30000 });
      await page.waitForTimeout(2000);

      // Noindex check
      try {
        const robotsMeta = await page.$('meta[name="robots"], meta[name="googlebot"]');
        if (robotsMeta) {
          const content = (await robotsMeta.getAttribute('content') || '').toLowerCase();
          if (content.includes('noindex')) result.noindex_pages.push(url);
        }
      } catch { /* ignore */ }

      // Title + meta description
      try {
        const pageTitle = await page.title();
        const descMeta = await page.$('meta[name="description"]');
        const descContent = descMeta ? ((await descMeta.getAttribute('content')) || '').trim() : '';
        result.page_meta.push({
          url,
          title: pageTitle.trim(),
          title_length: pageTitle.trim().length,
          desc: descContent,
          desc_length: descContent.length,
        });
      } catch { /* ignore */ }

      // H1 check
      try {
        const h1Elements = page.locator('h1');
        const h1Count = await h1Elements.count();
        if (h1Count === 0) result.h1_missing_pages.push(url);
        else if (h1Count > 1) result.h1_multiple_pages.push({ url, count: h1Count });
      } catch { /* ignore */ }

      // Canonical check
      try {
        const canonicalEl = await page.$('link[rel="canonical"]');
        if (!canonicalEl) {
          result.canonical_missing_pages.push(url);
        } else {
          const href = (await canonicalEl.getAttribute('href') || '').trim();
          if (href) {
            const normalize = (u: string) => u.replace(/\/$/, '').toLowerCase();
            if (normalize(href) !== normalize(url)) {
              result.canonical_mismatch_pages.push({ url, canonical: href });
            }
          } else {
            result.canonical_missing_pages.push(url);
          }
        }
      } catch { /* ignore */ }

      // Scroll to trigger lazy images
      for (let s = 0; s < 2; s++) {
        await page.evaluate('window.scrollTo(0, document.body.scrollHeight)');
        await page.waitForTimeout(1000);
      }
      await page.evaluate('window.scrollTo(0, 0)');
      await page.waitForTimeout(500);

      for (const fmt of imageFormatsFromHeaders.values()) allFormats.add(fmt);

      // Image analysis — only count content images (jpg, png, webp, avif); skip icons (svg, gif, bmp)
      const SKIP_EXTS = ['.svg', '.gif', '.bmp', '.ico'];
      const images = page.locator('img');
      const imgCount = await images.count();
      let countedImages = 0;
      let missingAlt = 0;
      let largeOnThisPage = 0;
      let maxOnThisPage = 0;

      for (let j = 0; j < imgCount; j++) {
        try {
          const img = images.nth(j);
          const src = (await img.getAttribute('src')) || '';
          const srcLower = src.toLowerCase();

          // Skip icon/vector formats by URL extension or content-type header
          const absoluteSrc = src.startsWith('http') ? src : null;
          const headerFmt = absoluteSrc ? imageFormatsFromHeaders.get(absoluteSrc) : undefined;
          // headerFmt is only set for tracked formats (jpg/png/webp/avif), so if image was
          // loaded and NOT in the map, check extension to decide whether to skip
          if (!headerFmt) {
            if (SKIP_EXTS.some(ext => srcLower.includes(ext))) continue;
          }

          countedImages++;
          const alt = await img.getAttribute('alt');
          if (!alt || alt.trim() === '') missingAlt++;

          if (!headerFmt && absoluteSrc) {
            if (srcLower.includes('.webp')) allFormats.add('webp');
            else if (srcLower.includes('.avif')) allFormats.add('avif');
            else if (srcLower.includes('.png')) allFormats.add('png');
            else if (srcLower.includes('.jpg') || srcLower.includes('.jpeg')) allFormats.add('jpg');
          }

          let sizeKb = absoluteSrc ? (imageSizes.get(absoluteSrc) || 0) : 0;
          if (sizeKb === 0 && absoluteSrc
            && !absoluteSrc.includes('pixel.wp.com')
            && !absoluteSrc.includes('gravatar.com')) {
            try {
              const headResp = await axios.head(absoluteSrc, { timeout: 5000, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SEOBot/1.0)' } });
              const cl = headResp.headers['content-length'];
              if (cl && parseInt(cl) > 0) {
                sizeKb = Math.floor(parseInt(cl) / 1024);
              } else {
                const getResp = await axios.get(absoluteSrc, { timeout: 8000, responseType: 'arraybuffer', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SEOBot/1.0)' } });
                sizeKb = Math.floor((getResp.data as Buffer).byteLength / 1024);
              }
            } catch { /* leave as 0 */ }
          }

          if (sizeKb > 100) largeOnThisPage++;
          if (sizeKb > maxOnThisPage) maxOnThisPage = sizeKb;
        } catch { continue; }
      }

      totalImages += countedImages;
      totalMissingAlt += missingAlt;
      totalLargeImages += largeOnThisPage;
      if (maxOnThisPage > globalMaxSize) globalMaxSize = maxOnThisPage;

      // Schema detection
      const schemaScripts = page.locator('script[type="application/ld+json"]');
      const schemaCount = await schemaScripts.count();
      if (schemaCount > 0) {
        pagesWithSchema++;
        for (let j = 0; j < schemaCount; j++) {
          try {
            const content = await schemaScripts.nth(j).innerText();
            const data = JSON.parse(content);
            const types: string[] = [];
            extractSchemaTypes(data, types);
            types.forEach(t => allSchemaTypes.add(t));
          } catch { continue; }
        }
      }

      // Text-to-HTML ratio check (only first 10 pages to keep crawl fast)
      if (i < 10) {
        try {
          const ratio = await getTextHtmlRatio(page);
          if (ratio < 10) result.low_text_html_pages.push(url);
        } catch { /* ignore */ }
      }

      // Unminified JS/CSS — only check the first page to avoid slow-down
      if (i === 0) {
        try {
          result.unminified_js_css_count = await countUnminifiedAssets(page);
        } catch { /* ignore */ }
      }

      if ((i + 1) % 10 === 0 || i === 0) {
        log.info(`  [${i + 1}/${urlsToCrawl.length}] ${imgCount} imgs, ${missingAlt} no-alt`);
      }

    } catch (err: any) {
      if (isNetworkError(err.message)) {
        log.warn(`  [${i + 1}/${urlsToCrawl.length}] Network error on ${url}`);
        const recovered = await waitForNetwork();
        if (recovered) {
          i--; // retry same page
          continue;
        }
      }
      errorCount++;
      log.warn(`  [${i + 1}/${urlsToCrawl.length}] Error: ${err.message}`);
    }
  }

  await page.close();

  result.total_images = totalImages;
  result.missing_alt = totalMissingAlt;
  result.large_images = totalLargeImages;
  result.max_image_size_kb = globalMaxSize;
  result.image_formats = Array.from(allFormats);
  result.has_schema = pagesWithSchema > 0;
  result.schema_types = Array.from(allSchemaTypes);
  result.pages_crawled = urlsToCrawl.length;

  log.info(`Crawl complete: ${urlsToCrawl.length} pages (${errorCount} errors), ${totalImages} imgs, ${totalMissingAlt} no-alt`);
  return result;
}
