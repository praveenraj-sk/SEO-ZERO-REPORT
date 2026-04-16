import 'dotenv/config';
import { Response as PwResponse } from 'playwright';
import { browserService } from './src/services/BrowserService';

const URL = 'https://www.dibber.in';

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

async function main() {
  console.log('\n========================================');
  console.log('  Single Page On-Page Analysis');
  console.log(`  ${URL}`);
  console.log('========================================\n');

  const context = await browserService.getContext();
  const page = await context.newPage();

  const imageSizes: Record<string, number> = {};
  page.on('response', (response: PwResponse) => {
    const ct = response.headers()['content-type'] || '';
    if (ct.includes('image')) {
      const size = parseInt(response.headers()['content-length'] || '0');
      if (size > 0) imageSizes[response.url()] = Math.floor(size / 1024);
    }
  });

  console.log('Loading page...');
  await page.goto(URL, { waitUntil: 'load', timeout: 30000 });
  await page.waitForTimeout(2000);

  // Scroll to trigger lazy images
  for (let s = 0; s < 3; s++) {
    await page.evaluate('window.scrollTo(0, document.body.scrollHeight)');
    await page.waitForTimeout(1000);
  }
  await page.evaluate('window.scrollTo(0, 0)');
  await page.waitForTimeout(1000);

  // ── Image Analysis ──
  const images = page.locator('img');
  const imgCount = await images.count();
  let missingAlt = 0;
  const formats = new Set<string>();
  const imageDetails: { src: string; alt: string | null; size?: number }[] = [];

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

      // Find matching size from network
      const sizeKb = Object.entries(imageSizes).find(([url]) => url.includes(src.split('/').pop() || ''))?.[1];
      imageDetails.push({ src: src.substring(0, 80), alt, size: sizeKb });
    } catch { continue; }
  }

  const largeImages = Object.values(imageSizes).filter(s => s > 100);
  const maxSize = imageSizes && Object.values(imageSizes).length > 0 ? Math.max(...Object.values(imageSizes)) : 0;

  // ── Schema Analysis ──
  const schemaScripts = page.locator('script[type="application/ld+json"]');
  const schemaCount = await schemaScripts.count();
  const schemaTypes: string[] = [];
  const schemaRaw: string[] = [];

  for (let j = 0; j < schemaCount; j++) {
    try {
      const content = await schemaScripts.nth(j).innerText();
      schemaRaw.push(content.substring(0, 200));
      extractSchemaTypes(JSON.parse(content), schemaTypes);
    } catch { continue; }
  }

  // ── Meta Tags ──
  const title = await page.title();
  const metaDesc = await page.locator('meta[name="description"]').getAttribute('content').catch(() => null);
  const h1s = await page.locator('h1').allInnerTexts();
  const h2s = await page.locator('h2').allInnerTexts();
  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href').catch(() => null);

  await page.close();

  // ── Print Results ──
  console.log('📄 META TAGS');
  console.log(`  Title:       ${title}`);
  console.log(`  Description: ${metaDesc || '❌ MISSING'}`);
  console.log(`  Canonical:   ${canonical || '❌ MISSING'}`);

  console.log('\n📝 HEADINGS');
  console.log(`  H1 (${h1s.length}): ${h1s.join(' | ') || '❌ NONE'}`);
  console.log(`  H2 (${h2s.length}): ${h2s.slice(0, 5).join(' | ')}${h2s.length > 5 ? '...' : ''}`);

  console.log('\n🖼️  IMAGES');
  console.log(`  Total:        ${imgCount}`);
  console.log(`  Missing Alt:  ${missingAlt} (${imgCount > 0 ? ((missingAlt / imgCount) * 100).toFixed(1) : 0}%)`);
  console.log(`  Large (>100KB): ${largeImages.length}`);
  console.log(`  Max Size:     ${maxSize} KB`);
  console.log(`  Formats:      ${Array.from(formats).join(', ') || 'none detected'}`);

  if (largeImages.length > 0) {
    console.log('\n  Large image sizes (KB):');
    Object.entries(imageSizes)
      .filter(([, s]) => s > 100)
      .sort(([, a], [, b]) => b - a)
      .forEach(([url, size]) => console.log(`    ${size}KB  ${url.split('/').pop()}`));
  }

  console.log('\n  Images with missing alt:');
  imageDetails.filter(i => !i.alt || i.alt.trim() === '').slice(0, 10).forEach(i => {
    console.log(`    ❌ ${i.src}`);
  });

  console.log('\n🔖 SCHEMA MARKUP');
  console.log(`  Scripts found: ${schemaCount}`);
  console.log(`  Types: ${schemaTypes.length ? schemaTypes.join(', ') : '❌ NONE'}`);

  console.log('\n========================================\n');
  process.exit(0);
}

main().catch(err => {
  console.error('Failed:', err.message);
  process.exit(1);
});
