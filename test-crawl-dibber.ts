import 'dotenv/config';
import axios from 'axios';
import { browserService } from './src/services/BrowserService';
import { writeFileSync } from 'fs';

interface PageAnalysis {
  url: string;
  total_images: number;
  missing_alt: number;
  large_images: number;
  max_image_size_kb: number;
  image_formats: string[];
  has_schema: boolean;
  schema_types: string[];
  error?: string;
}

// Parse sitemap XML to extract URLs
function extractUrls(xml: string): string[] {
  const urls: string[] = [];
  const regex = /<loc>(.*?)<\/loc>/g;
  let match;
  while ((match = regex.exec(xml)) !== null) {
    urls.push(match[1]);
  }
  return urls;
}

function extractSchemaTypes(data: any, types: string[]): void {
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    if ('@graph' in data) {
      for (const item of data['@graph']) extractSchemaTypes(item, types);
    } else if ('@type' in data) {
      const t = data['@type'];
      if (Array.isArray(t)) types.push(...t);
      else types.push(t);
    }
  } else if (Array.isArray(data)) {
    for (const item of data) extractSchemaTypes(item, types);
  }
}

// Wait for network to come back (poll every 10s, up to 2 min)
async function waitForNetwork(maxWaitSec = 120): Promise<boolean> {
  console.log(`\n  ⏳ Network down. Waiting up to ${maxWaitSec}s for reconnection...`);
  let waited = 0;
  while (waited < maxWaitSec) {
    await new Promise(r => setTimeout(r, 10000));
    waited += 10;
    try {
      await axios.get('https://www.google.com', { timeout: 5000 });
      console.log(`  ✅ Network is back after ${waited}s! Continuing...\n`);
      return true;
    } catch {
      console.log(`  ... still waiting (${waited}s/${maxWaitSec}s)`);
    }
  }
  console.log(`  ❌ Network not recovered after ${maxWaitSec}s`);
  return false;
}

function isNetworkError(msg: string): boolean {
  return msg.includes('ERR_INTERNET_DISCONNECTED') || msg.includes('ERR_NETWORK_CHANGED') || msg.includes('ERR_NAME_NOT_RESOLVED') || msg.includes('ERR_CONNECTION_REFUSED');
}

async function main() {
  console.log('\n=============================================');
  console.log('  FULL CRAWL: dibber.in (pages + branches)');
  console.log('=============================================\n');

  // Step 1: Fetch sitemap URLs
  console.log('Fetching sitemaps...');
  const [pagesXml, branchesXml] = await Promise.all([
    axios.get('https://www.dibber.in/pages-sitemap.xml', { timeout: 15000 }).then(r => r.data),
    axios.get('https://www.dibber.in/dynamic-branches-sitemap.xml', { timeout: 15000 }).then(r => r.data),
  ]);

  const pageUrls = extractUrls(pagesXml);
  const branchUrls = extractUrls(branchesXml);
  const allUrls = [...pageUrls, ...branchUrls];

  console.log(`  Pages: ${pageUrls.length} URLs`);
  console.log(`  Branches: ${branchUrls.length} URLs`);
  console.log(`  Total: ${allUrls.length} URLs to crawl\n`);

  // Step 2: Connect browser
  const context = await browserService.getContext();
  const page = await context.newPage();

  // Track image sizes via network
  const imageSizes: Record<string, number> = {};
  page.on('response', (response) => {
    const contentType = response.headers()['content-type'] || '';
    if (contentType.includes('image')) {
      const size = parseInt(response.headers()['content-length'] || '0');
      if (size > 0) imageSizes[response.url()] = Math.floor(size / 1024);
    }
  });

  // Step 3: Crawl each page
  const results: PageAnalysis[] = [];
  let totalImages = 0, totalMissingAlt = 0, totalLargeImages = 0;
  let globalMaxSize = 0;
  const allFormats = new Set<string>();
  const allSchemaTypes = new Set<string>();
  let schemasFound = 0;
  let errorCount = 0;

  for (let i = 0; i < allUrls.length; i++) {
    const url = allUrls[i];
    const label = i < pageUrls.length ? 'PAGE' : 'BRANCH';
    const progress = `[${i + 1}/${allUrls.length}]`;

    try {
      // Clear image sizes for this page
      for (const key of Object.keys(imageSizes)) delete imageSizes[key];

      await page.goto(url, { waitUntil: 'load', timeout: 30000 });
      await page.waitForTimeout(2000);

      // Scroll to trigger lazy images (2 scrolls for speed)
      for (let s = 0; s < 2; s++) {
        await page.evaluate('window.scrollTo(0, document.body.scrollHeight)');
        await page.waitForTimeout(1000);
      }
      await page.evaluate('window.scrollTo(0, 0)');
      await page.waitForTimeout(500);

      // Image analysis
      const images = page.locator('img');
      const imgCount = await images.count();
      let missingAlt = 0;
      const formats = new Set<string>();

      for (let j = 0; j < imgCount; j++) {
        try {
          const img = images.nth(j);
          const alt = await img.getAttribute('alt');
          const src = (await img.getAttribute('src')) || '';
          if (!alt || alt.trim() === '') missingAlt++;
          const srcLower = src.toLowerCase();
          if (srcLower.includes('.webp')) formats.add('webp');
          else if (srcLower.includes('.avif')) formats.add('avif');
          else if (srcLower.includes('.svg')) formats.add('svg');
          else if (srcLower.includes('.png')) formats.add('png');
          else if (srcLower.includes('.jpg') || srcLower.includes('.jpeg')) formats.add('jpg');
          else if (srcLower.includes('.gif')) formats.add('gif');
        } catch { continue; }
      }

      const largeImages = Object.values(imageSizes).filter(s => s > 100).length;
      const maxSize = Object.values(imageSizes).length > 0 ? Math.max(...Object.values(imageSizes)) : 0;

      // Schema detection
      const schemaScripts = page.locator('script[type="application/ld+json"]');
      const schemaCount = await schemaScripts.count();
      const schemaTypes: string[] = [];
      if (schemaCount > 0) {
        for (let j = 0; j < schemaCount; j++) {
          try {
            const content = await schemaScripts.nth(j).innerText();
            const data = JSON.parse(content);
            extractSchemaTypes(data, schemaTypes);
          } catch { continue; }
        }
      }

      const analysis: PageAnalysis = {
        url,
        total_images: imgCount,
        missing_alt: missingAlt,
        large_images: largeImages,
        max_image_size_kb: maxSize,
        image_formats: Array.from(formats),
        has_schema: schemaCount > 0,
        schema_types: schemaTypes,
      };
      results.push(analysis);

      // Accumulate totals
      totalImages += imgCount;
      totalMissingAlt += missingAlt;
      totalLargeImages += largeImages;
      if (maxSize > globalMaxSize) globalMaxSize = maxSize;
      formats.forEach(f => allFormats.add(f));
      schemaTypes.forEach(t => allSchemaTypes.add(t));
      if (schemaCount > 0) schemasFound++;

      console.log(`${progress} ${label} ${url.replace('https://www.dibber.in', '')} → ${imgCount} imgs, ${missingAlt} no-alt, ${largeImages} large${schemaTypes.length ? ', schema: ' + schemaTypes.join(',') : ''}`);

    } catch (err: any) {
      if (isNetworkError(err.message)) {
        console.log(`${progress} ${label} ${url.replace('https://www.dibber.in', '')} → NETWORK ERROR`);
        const recovered = await waitForNetwork();
        if (recovered) {
          i--; // retry same page
          continue;
        }
      }
      errorCount++;
      results.push({ url, total_images: 0, missing_alt: 0, large_images: 0, max_image_size_kb: 0, image_formats: [], has_schema: false, schema_types: [], error: err.message });
      console.log(`${progress} ${label} ${url.replace('https://www.dibber.in', '')} → ERROR: ${err.message}`);
    }
  }

  await page.close();

  // Step 4: Summary
  const altPercent = totalImages > 0 ? ((totalMissingAlt / totalImages) * 100).toFixed(1) : '0';

  console.log('\n\n=============================================');
  console.log('          SITE-WIDE SUMMARY: dibber.in');
  console.log('=============================================\n');
  console.log(`  Pages Crawled:      ${results.length} (${errorCount} errors)`);
  console.log(`  Total Images:       ${totalImages}`);
  console.log(`  Missing Alt:        ${totalMissingAlt} (${altPercent}%)`);
  console.log(`  Large Images:       ${totalLargeImages} (>100KB)`);
  console.log(`  Max Image Size:     ${globalMaxSize} KB`);
  console.log(`  Image Formats:      ${Array.from(allFormats).join(', ')}`);
  console.log(`  Pages w/ Schema:    ${schemasFound}/${results.length}`);
  console.log(`  Schema Types:       ${Array.from(allSchemaTypes).join(', ')}`);

  // Image Risk
  const altRatio = totalImages > 0 ? totalMissingAlt / totalImages : 0;
  let risk = 'Low Risk';
  if (altRatio > 0.5 || totalLargeImages > 5) risk = 'High Risk';
  else if (altRatio > 0.2 || totalLargeImages > 2) risk = 'Medium Risk';
  console.log(`  Image Risk:         ${risk}`);

  console.log('\n=============================================\n');

  // Save detailed results
  writeFileSync('crawl-dibber-results.json', JSON.stringify({ summary: { pages_crawled: results.length, total_images: totalImages, missing_alt: totalMissingAlt, missing_alt_percent: altPercent, large_images: totalLargeImages, max_image_size_kb: globalMaxSize, image_formats: Array.from(allFormats), schema_types: Array.from(allSchemaTypes), pages_with_schema: schemasFound, image_risk: risk }, pages: results }, null, 2));
  console.log('Detailed results saved to crawl-dibber-results.json');

  process.exit(0);
}

main().catch(err => { console.error('Failed:', err.message); process.exit(1); });
