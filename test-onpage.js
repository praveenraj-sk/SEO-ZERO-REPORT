// Test script: Full On-Page Analysis for a single domain with detailed output
// Usage: node test-onpage.js

const axios = require('axios');
const { chromium } = require('playwright');

const DOMAIN = 'www.dibber.in';
const SINGLE_URL = 'https://www.dibber.in/branches/preschool-sholinganallur-chennai';

function extractLocTags(xml) {
  const urls = [];
  const regex = /<loc>(.*?)<\/loc>/g;
  let match;
  while ((match = regex.exec(xml)) !== null) urls.push(match[1]);
  return urls;
}

function isBlogUrl(url) {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    const blogPaths = ['/blog/', '/posts/', '/article/', '/articles/', '/news/', '/insights/', '/resources/'];
    if (!blogPaths.some(bp => pathname.includes(bp))) return false;
    const excludes = ['/category/', '/tag/', '/author/', '/page/'];
    if (excludes.some(ex => pathname.includes(ex))) return false;
    const segments = pathname.split('/').filter(Boolean);
    return segments.length >= 2;
  } catch { return false; }
}

async function run() {
  console.log('='.repeat(70));
  console.log(`ON-PAGE ANALYSIS: ${DOMAIN}`);
  console.log('='.repeat(70));

  // ── STEP 1: Sitemap Discovery ──
  console.log('\n── STEP 1: Sitemap Discovery ──');

  let sitemapUrl = `https://${DOMAIN}/sitemap.xml`;
  try {
    const robotsResp = await axios.get(`https://${DOMAIN}/robots.txt`, { timeout: 10000 });
    const sitemapMatch = robotsResp.data.match(/Sitemap:\s*(.*)/i);
    if (sitemapMatch) {
      sitemapUrl = sitemapMatch[1].trim();
      console.log(`Found sitemap in robots.txt: ${sitemapUrl}`);
    }
  } catch (e) {
    console.log(`No robots.txt found, using default: ${sitemapUrl}`);
  }

  let allUrls = [];
  try {
    const sitemapResp = await axios.get(sitemapUrl, { timeout: 10000 });
    const xml = sitemapResp.data;
    const isIndex = xml.includes('<sitemapindex');
    console.log(`Sitemap type: ${isIndex ? 'Index (multiple sub-sitemaps)' : 'Single sitemap'}`);

    if (isIndex) {
      const subUrls = extractLocTags(xml);
      console.log(`Sub-sitemaps found: ${subUrls.length}`);
      for (const subUrl of subUrls) {
        try {
          const subResp = await axios.get(subUrl, { timeout: 10000 });
          const subPageUrls = extractLocTags(subResp.data);
          console.log(`  ${subUrl} → ${subPageUrls.length} URLs`);
          allUrls.push(...subPageUrls);
        } catch (e) {
          console.log(`  ${subUrl} → ERROR: ${e.message}`);
        }
      }
    } else {
      allUrls = extractLocTags(xml);
    }
  } catch (e) {
    console.log(`Sitemap fetch failed: ${e.message}`);
  }

  const blogUrls = allUrls.filter(u => isBlogUrl(u));
  console.log(`\nTotal URLs from sitemap: ${allUrls.length}`);
  console.log(`Blog URLs detected: ${blogUrls.length}`);
  allUrls.forEach((u, i) => console.log(`  ${i + 1}. ${u}`));

  const urlsToCrawl = SINGLE_URL ? [SINGLE_URL] : allUrls.length > 0 ? allUrls : [`https://${DOMAIN}`];
  console.log(`\nURLs to crawl: ${urlsToCrawl.length}`);

  // ── STEP 2: Browser Crawl ──
  console.log('\n── STEP 2: Browser Crawl (Playwright) ──');

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const imageSizes = {};
  page.on('response', (response) => {
    const contentType = response.headers()['content-type'] || '';
    if (contentType.includes('image')) {
      const size = parseInt(response.headers()['content-length'] || '0');
      if (size > 0) imageSizes[response.url()] = Math.floor(size / 1024);
    }
  });

  let grandTotalImages = 0;
  let grandTotalMissingAlt = 0;
  let grandTotalLargeImages = 0;
  let globalMaxSize = 0;
  const allFormats = new Set();
  const allSchemaTypes = new Set();
  let pagesWithSchema = 0;

  for (let i = 0; i < urlsToCrawl.length; i++) {
    const url = urlsToCrawl[i];
    console.log(`\n--- Page ${i + 1}/${urlsToCrawl.length}: ${url} ---`);

    // Clear image sizes for this page
    for (const key of Object.keys(imageSizes)) delete imageSizes[key];

    try {
      await page.goto(url, { waitUntil: 'load', timeout: 30000 });
      await page.waitForTimeout(2000);

      // Scroll to trigger lazy images
      for (let s = 0; s < 2; s++) {
        await page.evaluate('window.scrollTo(0, document.body.scrollHeight)');
        await page.waitForTimeout(1000);
      }
      await page.evaluate('window.scrollTo(0, 0)');
      await page.waitForTimeout(500);

      // ── Image Analysis ──
      const images = page.locator('img');
      const imgCount = await images.count();
      let missingAlt = 0;
      const pageFormats = [];
      const perImageSizes = [];

      console.log(`  Images found: ${imgCount}`);

      for (let j = 0; j < imgCount; j++) {
        try {
          const img = images.nth(j);
          const alt = await img.getAttribute('alt');
          const src = (await img.getAttribute('src')) || '';
          const hasAlt = alt && alt.trim() !== '';

          // Detect format
          let format = 'unknown';
          const srcLower = src.toLowerCase();
          if (srcLower.includes('.webp')) format = 'webp';
          else if (srcLower.includes('.avif')) format = 'avif';
          else if (srcLower.includes('.svg')) format = 'svg';
          else if (srcLower.includes('.png')) format = 'png';
          else if (srcLower.includes('.jpg') || srcLower.includes('.jpeg')) format = 'jpg';
          else if (srcLower.includes('.gif')) format = 'gif';

          allFormats.add(format);
          pageFormats.push(format);

          if (!hasAlt) missingAlt++;

          // Find size from response listener first
          let sizeKb = 0;
          const absoluteSrc = src.startsWith('http') ? src : null;
          for (const [respUrl, sz] of Object.entries(imageSizes)) {
            if (src && respUrl.includes(src.split('?')[0].split('/').pop())) {
              sizeKb = sz;
              break;
            }
          }

          // If size not captured via response listener, do a HEAD request
          if (sizeKb === 0 && absoluteSrc && !absoluteSrc.includes('pixel.wp.com') && !absoluteSrc.includes('gravatar.com')) {
            try {
              const headResp = await axios.head(absoluteSrc, { timeout: 5000 });
              const cl = headResp.headers['content-length'];
              if (cl && parseInt(cl) > 0) {
                sizeKb = Math.floor(parseInt(cl) / 1024);
              } else {
                // HEAD didn't give content-length — do a GET to measure actual size
                const getResp = await axios.get(absoluteSrc, { timeout: 8000, responseType: 'arraybuffer' });
                sizeKb = Math.floor(getResp.data.byteLength / 1024);
              }
            } catch { /* leave as 0 */ }
          }

          const shortSrc = src.length > 80 ? src.substring(0, 77) + '...' : src;
          const altDisplay = hasAlt ? `"${alt.substring(0, 30)}"` : 'MISSING';
          const isExcluded = absoluteSrc && (absoluteSrc.includes('pixel.wp.com') || absoluteSrc.includes('gravatar.com'));
          const sizeDisplay = sizeKb > 0 ? `${sizeKb}KB` : (isExcluded ? 'tracking-pixel' : absoluteSrc ? 'fetch-failed' : 'relative-src');
          const flag = (!hasAlt ? ' ⚠ NO ALT' : '') + (sizeKb > 100 ? ' ⚠ LARGE' : '');

          perImageSizes.push(sizeKb);
          console.log(`    img[${j}]: ${format} | alt=${altDisplay} | size=${sizeDisplay}${flag}`);
          console.log(`            src: ${shortSrc}`);
        } catch { continue; }
      }

      // Count large/max from per-image sizes (includes HEAD/GET fallback)
      const largeOnThisPage = perImageSizes.filter(s => s > 100).length;
      const maxOnThisPage = perImageSizes.length > 0 ? Math.max(...perImageSizes) : 0;

      console.log(`\n  Page summary: ${imgCount} images, ${missingAlt} missing alt, ${largeOnThisPage} over 100KB, max=${maxOnThisPage}KB`);

      grandTotalImages += imgCount;
      grandTotalMissingAlt += missingAlt;
      grandTotalLargeImages += largeOnThisPage;
      if (maxOnThisPage > globalMaxSize) globalMaxSize = maxOnThisPage;

      // ── Schema Detection ──
      const schemaScripts = page.locator('script[type="application/ld+json"]');
      const schemaCount = await schemaScripts.count();
      if (schemaCount > 0) {
        pagesWithSchema++;
        console.log(`  Schema markup: ${schemaCount} script(s) found`);
        for (let j = 0; j < schemaCount; j++) {
          try {
            const content = await schemaScripts.nth(j).innerText();
            const data = JSON.parse(content);
            const types = [];
            extractSchemaTypes(data, types);
            types.forEach(t => allSchemaTypes.add(t));
            console.log(`    Schema[${j}]: types = [${types.join(', ')}]`);
          } catch (e) {
            console.log(`    Schema[${j}]: parse error`);
          }
        }
      } else {
        console.log(`  Schema markup: none`);
      }
    } catch (err) {
      console.log(`  ERROR: ${err.message}`);
    }
  }

  await page.close();
  await browser.close();

  // ── STEP 3: Final Results ──
  console.log('\n' + '='.repeat(70));
  console.log('FINAL RESULTS');
  console.log('='.repeat(70));
  console.log(`Pages crawled:     ${urlsToCrawl.length}`);
  console.log(`Blog count:        ${blogUrls.length}`);
  console.log(`Total images:      ${grandTotalImages}`);
  console.log(`Missing alt text:  ${grandTotalMissingAlt}`);
  console.log(`Large images:      ${grandTotalLargeImages} (over 100KB)`);
  console.log(`Max image size:    ${globalMaxSize}KB`);
  console.log(`Image formats:     ${Array.from(allFormats).join(', ')}`);
  console.log(`Has schema:        ${pagesWithSchema > 0}`);
  console.log(`Schema types:      ${Array.from(allSchemaTypes).join(', ') || 'none'}`);
  console.log('='.repeat(70));
}

function extractSchemaTypes(data, schemaTypes) {
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    if ('@graph' in data) {
      for (const item of data['@graph']) extractSchemaTypes(item, schemaTypes);
    } else if ('@type' in data) {
      const t = data['@type'];
      if (Array.isArray(t)) schemaTypes.push(...t);
      else schemaTypes.push(t);
    }
  } else if (Array.isArray(data)) {
    for (const item of data) extractSchemaTypes(item, schemaTypes);
  }
}

run().catch(e => console.error('FATAL:', e.message));
