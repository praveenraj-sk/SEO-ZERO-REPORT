import 'dotenv/config';
import { chromium } from 'playwright';

async function main() {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  const context = browser.contexts()[0];
  const pages = context.pages();

  const semrushPage = pages.find(p => p.url().includes('semrush'));
  if (!semrushPage) {
    console.log('No SEMRush tab found. Pages:', pages.map(p => p.url()));
    process.exit(1);
  }

  console.log('Page URL:', semrushPage.url());

  // Check if standard table exists
  const tableCount = await semrushPage.locator('table').count();
  console.log(`\n<table> elements: ${tableCount}`);

  const tbodyCount = await semrushPage.locator('table tbody tr').count();
  console.log(`<table tbody tr> elements: ${tbodyCount}`);

  // Check for keyword elements to find the parent row structure
  const kwEls = semrushPage.locator('a[data-at="display-keyword"]');
  const kwCount = await kwEls.count();
  console.log(`\nKeyword links found: ${kwCount}`);

  if (kwCount > 0) {
    // Get the first keyword's parent hierarchy
    const firstKw = kwEls.first();
    const parentRow = firstKw.locator('xpath=ancestor::tr');
    const parentDiv = firstKw.locator('xpath=ancestor::div[@role="row"]');
    const parentAnyRow = firstKw.locator('xpath=ancestor::*[contains(@class,"row") or contains(@class,"Row")]');

    console.log(`\nParent <tr>: ${await parentRow.count()}`);
    console.log(`Parent div[role="row"]: ${await parentDiv.count()}`);
    console.log(`Parent with "row" class: ${await parentAnyRow.count()}`);

    // Get outerHTML of nearest row-like ancestor
    const nearestParent = firstKw.locator('xpath=..');
    const pp = nearestParent.locator('xpath=..');
    const ppp = pp.locator('xpath=..');
    const pppp = ppp.locator('xpath=..');

    const tagName = await nearestParent.evaluate(el => el.tagName + ' | ' + el.className.substring(0, 80));
    const tagName2 = await pp.evaluate(el => el.tagName + ' | ' + el.className.substring(0, 80));
    const tagName3 = await ppp.evaluate(el => el.tagName + ' | ' + el.className.substring(0, 80));
    const tagName4 = await pppp.evaluate(el => el.tagName + ' | ' + el.className.substring(0, 80));

    console.log(`\nKeyword parent chain:`);
    console.log(`  1: ${tagName}`);
    console.log(`  2: ${tagName2}`);
    console.log(`  3: ${tagName3}`);
    console.log(`  4: ${tagName4}`);

    // Check for volume/position in same ancestor
    for (let level = 1; level <= 5; level++) {
      const xpath = 'xpath=' + new Array(level).fill('..').join('/');
      const ancestor = firstKw.locator(xpath);
      const volInside = ancestor.locator('div[name="volume"]');
      const posInside = ancestor.locator('div[name="position"]');
      const volCount = await volInside.count();
      const posCount = await posInside.count();
      if (volCount > 0 || posCount > 0) {
        console.log(`\nLevel ${level} ancestor has: volume=${volCount}, position=${posCount}`);
        const ancestorTag = await ancestor.evaluate(el => el.tagName + '.' + (el.getAttribute('data-ui-name') || '') + ' | role=' + (el.getAttribute('role') || ''));
        console.log(`  Element: ${ancestorTag}`);
        break;
      }
    }
  }

  process.exit(0);
}

main().catch(err => { console.error(err.message); process.exit(1); });
