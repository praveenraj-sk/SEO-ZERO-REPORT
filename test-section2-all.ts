import 'dotenv/config';
import axios from 'axios';
import { browserService } from './src/services/BrowserService';
import { randomDelay } from './src/utils/delay';

const SERPAPI_KEY = process.env.SERPAPI_KEY;
const domains = ['aachiglobalschool.com', 'dibber.in'];

// ─── SerpAPI with configurable params ───
async function serpapi(domain: string, gl?: string): Promise<{ total: number; organic_count: number }> {
  const params: any = {
    engine: 'google',
    q: `site:${domain}`,
    api_key: SERPAPI_KEY,
    num: 10,
    filter: 0,
  };
  if (gl) params.gl = gl;

  const resp = await axios.get('https://serpapi.com/search', { params, timeout: 30000 });
  const data = resp.data;
  const total = data.search_information?.total_results || 0;
  const organic_count = (data.organic_results || []).length;
  return { total, organic_count };
}

// ─── Google Browser estimate ───
async function browserEstimate(domain: string): Promise<number> {
  const context = await browserService.getContext();
  const page = await context.newPage();

  try {
    await page.goto(`https://www.google.com/search?q=site:${domain}&filter=0`, { waitUntil: 'domcontentloaded' });
    await randomDelay(3000, 5000);

    // Check captcha
    const bodyText = await page.locator('body').innerText({ timeout: 5000 }).catch(() => '');
    if (bodyText.toLowerCase().includes('unusual traffic') || bodyText.toLowerCase().includes('not a robot')) {
      console.log(`  ⚠ CAPTCHA detected for ${domain}! Waiting 120s for manual solve...`);
      let waited = 0;
      while (waited < 120) {
        await page.waitForTimeout(3000);
        waited += 3;
        const text = await page.locator('body').innerText({ timeout: 3000 }).catch(() => '');
        if (!text.toLowerCase().includes('unusual traffic') && !text.toLowerCase().includes('not a robot')) {
          console.log('  CAPTCHA solved!');
          await page.waitForTimeout(2000);
          break;
        }
      }
    }

    const resultStats = page.locator('#result-stats');
    if (await resultStats.count() === 0) return 0;
    const statsText = await resultStats.innerText({ timeout: 3000 });
    if (statsText.toLowerCase().includes('did not match')) return 0;
    const match = statsText.match(/([\d,]+) result/);
    if (!match) return 0;
    return parseInt(match[1].replace(/,/g, ''));
  } finally {
    await page.close();
  }
}

// ─── Main ───
async function main() {
  console.log('\n========================================');
  console.log('  SECTION 2: Indexed Pages - Full Test');
  console.log('========================================\n');

  const results: Record<string, Record<string, number>> = {};

  for (const domain of domains) {
    results[domain] = {};
    console.log(`\n--- ${domain} ---`);

    // Test 1: SerpAPI - No location
    try {
      const r = await serpapi(domain);
      results[domain]['SerpAPI (no gl)'] = r.total;
      console.log(`  SerpAPI (no gl):     ${r.total} total, ${r.organic_count} organic shown`);
    } catch (e: any) {
      console.log(`  SerpAPI (no gl):     ERROR - ${e.message}`);
      results[domain]['SerpAPI (no gl)'] = 0;
    }

    // Test 2: SerpAPI - India
    try {
      const r = await serpapi(domain, 'in');
      results[domain]['SerpAPI (gl=in)'] = r.total;
      console.log(`  SerpAPI (gl=in):     ${r.total} total, ${r.organic_count} organic shown`);
    } catch (e: any) {
      console.log(`  SerpAPI (gl=in):     ERROR - ${e.message}`);
      results[domain]['SerpAPI (gl=in)'] = 0;
    }

    // Test 3: SerpAPI - US
    try {
      const r = await serpapi(domain, 'us');
      results[domain]['SerpAPI (gl=us)'] = r.total;
      console.log(`  SerpAPI (gl=us):     ${r.total} total, ${r.organic_count} organic shown`);
    } catch (e: any) {
      console.log(`  SerpAPI (gl=us):     ERROR - ${e.message}`);
      results[domain]['SerpAPI (gl=us)'] = 0;
    }
  }

  // Test 4: Google Browser (do both domains together to reuse session)
  console.log('\n--- Google Browser Estimate ---');
  for (const domain of domains) {
    try {
      const count = await browserEstimate(domain);
      results[domain]['Google Browser'] = count;
      console.log(`  ${domain}: ${count} results`);
      await randomDelay(5000, 8000);
    } catch (e: any) {
      console.log(`  ${domain}: ERROR - ${e.message}`);
      results[domain]['Google Browser'] = 0;
    }
  }

  // ─── Final Summary Table ───
  console.log('\n\n========================================');
  console.log('         FINAL RESULTS SUMMARY');
  console.log('========================================\n');

  const methods = ['SerpAPI (no gl)', 'SerpAPI (gl=in)', 'SerpAPI (gl=us)', 'Google Browser'];

  // Header
  const colWidth = 18;
  const domainWidth = 25;
  let header = 'Domain'.padEnd(domainWidth);
  for (const m of methods) header += m.padStart(colWidth);
  console.log(header);
  console.log('-'.repeat(domainWidth + colWidth * methods.length));

  // Rows
  for (const domain of domains) {
    let row = domain.padEnd(domainWidth);
    for (const m of methods) {
      const val = results[domain][m] ?? '-';
      row += String(val).padStart(colWidth);
    }
    console.log(row);
  }

  console.log('\n========================================\n');
  process.exit(0);
}

main().catch((err) => {
  console.error('Test failed:', err.message);
  process.exit(1);
});
