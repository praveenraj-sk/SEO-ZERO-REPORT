import 'dotenv/config';
import { chromium } from 'playwright';

async function main() {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  const context = browser.contexts()[0];
  const pages = context.pages();

  // Find the SEMRush tab
  const semrushPage = pages.find(p => p.url().includes('semrush'));
  if (!semrushPage) {
    console.log('No SEMRush tab found. Available pages:');
    for (const p of pages) console.log(`  - ${p.url()}`);
    process.exit(1);
  }

  console.log(`Found SEMRush page: ${semrushPage.url()}\n`);

  // Debug: Check position column structure
  console.log('=== Position column debug ===');
  const positionCells = semrushPage.locator('div[name="position"]');
  const posCount = await positionCells.count();
  console.log(`Found ${posCount} position cells`);

  for (let i = 0; i < Math.min(posCount, 5); i++) {
    const html = await positionCells.nth(i).innerHTML({ timeout: 3000 });
    console.log(`Position cell ${i}: ${html.substring(0, 300)}`);
  }

  // Try alternative selectors for position
  console.log('\n=== Try alternative position selectors ===');
  const alts = [
    'td[data-at="position"] span',
    'div[name="position"] span',
    'div[name="position"]',
    '[data-at="position"]',
    'td.position span',
  ];
  for (const sel of alts) {
    const count = await semrushPage.locator(sel).count();
    if (count > 0) {
      const text = await semrushPage.locator(sel).first().innerText({ timeout: 2000 }).catch(() => 'ERR');
      console.log(`  ${sel} → count=${count}, first="${text}"`);
    }
  }

  // Debug: Check the apply button for Top 10 filter
  console.log('\n=== Filter apply buttons debug ===');
  const applyBtns = semrushPage.locator('button[data-ui-name="Button"]');
  const btnCount = await applyBtns.count();
  for (let i = 0; i < Math.min(btnCount, 15); i++) {
    const text = await applyBtns.nth(i).innerText({ timeout: 1000 }).catch(() => '');
    const dataAt = await applyBtns.nth(i).getAttribute('data-at').catch(() => '');
    if (text || dataAt) console.log(`  Button ${i}: text="${text}" data-at="${dataAt}"`);
  }

  process.exit(0);
}

main().catch(err => { console.error(err.message); process.exit(1); });
