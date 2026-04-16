import 'dotenv/config';
import { chromium } from 'playwright';

async function main() {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  const context = browser.contexts()[0];
  const pages = context.pages();
  const semrushPage = pages.find(p => p.url().includes('semrush'));
  if (!semrushPage) { console.log('No SEMRush tab'); process.exit(1); }

  // Check what's inside first keyword row
  const rows = semrushPage.locator('div[role="row"]').filter({ has: semrushPage.locator('a[data-at="display-keyword"]') });
  const rowCount = await rows.count();
  console.log(`Keyword rows: ${rowCount}`);

  if (rowCount > 0) {
    const firstRow = rows.first();
    // List all div[name=...] inside the row
    const namedDivs = firstRow.locator('div[name]');
    const ndCount = await namedDivs.count();
    console.log(`\nNamed divs inside first row: ${ndCount}`);
    for (let i = 0; i < ndCount; i++) {
      const name = await namedDivs.nth(i).getAttribute('name');
      const text = await namedDivs.nth(i).innerText({ timeout: 2000 }).catch(() => 'ERR');
      console.log(`  div[name="${name}"] → "${text}"`);
    }

    // Also check role="gridcell" or role="cell"
    const cells = firstRow.locator('[role="gridcell"], [role="cell"]');
    const cellCount = await cells.count();
    console.log(`\nCells (gridcell/cell) in first row: ${cellCount}`);
    for (let i = 0; i < Math.min(cellCount, 10); i++) {
      const text = await cells.nth(i).innerText({ timeout: 2000 }).catch(() => 'ERR');
      console.log(`  Cell ${i}: "${text.substring(0, 60)}"`);
    }

    // Check first row full text
    const rowText = await firstRow.innerText({ timeout: 5000 }).catch(() => 'ERR');
    console.log(`\nFirst row full text: "${rowText.substring(0, 200)}"`);
  }

  // Check where volume divs actually live
  const volDivs = semrushPage.locator('div[name="volume"]');
  const volCount = await volDivs.count();
  console.log(`\n\nTotal div[name="volume"] on page: ${volCount}`);
  if (volCount > 0) {
    const volParent = volDivs.first().locator('xpath=..');
    const parentInfo = await volParent.evaluate(el => `${el.tagName} role=${el.getAttribute('role')} class=${el.className.substring(0, 60)}`);
    console.log(`Volume parent: ${parentInfo}`);
  }

  // Check position divs
  const posDivs = semrushPage.locator('div[name="position"]');
  const posCount = await posDivs.count();
  console.log(`\nTotal div[name="position"] on page: ${posCount}`);
  if (posCount > 0) {
    const first = posDivs.first();
    const text = await first.innerText({ timeout: 2000 }).catch(() => 'ERR');
    const html = await first.innerHTML({ timeout: 2000 }).catch(() => 'ERR');
    console.log(`First position text: "${text}"`);
    console.log(`First position HTML: "${html.substring(0, 200)}"`);
  }

  process.exit(0);
}

main().catch(err => { console.error(err.message); process.exit(1); });
