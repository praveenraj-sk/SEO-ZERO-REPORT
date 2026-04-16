import 'dotenv/config';
import { browserService } from './src/services/BrowserService';

const URL = 'https://www.dibber.in/branches/preschool-sholinganallur-chennai';

async function main() {
  const context = await browserService.getContext();
  const page = await context.newPage();

  await page.goto(URL, { waitUntil: 'load', timeout: 30000 });
  await page.waitForTimeout(2000);
  for (let s = 0; s < 3; s++) {
    await page.evaluate('window.scrollTo(0, document.body.scrollHeight)');
    await page.waitForTimeout(1000);
  }

  const imgData: any[] = await page.evaluate(`
    Array.from(document.querySelectorAll('img')).map((img, i) => {
      const style = window.getComputedStyle(img);
      const rect = img.getBoundingClientRect();
      return {
        index: i + 1,
        src: (img.getAttribute('src') || '').substring(0, 80),
        alt: img.getAttribute('alt'),
        display: style.display,
        visibility: style.visibility,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    })
  `);

  const visible = imgData.filter(i => i.display !== 'none' && i.visibility !== 'hidden' && i.width > 0 && i.height > 0);
  const hidden = imgData.filter(i => i.display === 'none' || i.visibility === 'hidden' || i.width === 0 || i.height === 0);

  console.log(`\nTotal <img> tags found: ${imgData.length}`);
  console.log(`  Visible (has size): ${visible.length}`);
  console.log(`  Hidden/zero-size:   ${hidden.length}`);

  console.log('\n── VISIBLE IMAGES ──');
  visible.forEach(i => console.log(`  [${i.index}] ${i.width}x${i.height}px  alt="${i.alt ?? '❌MISSING'}"  ${i.src}`));

  console.log('\n── HIDDEN / ZERO-SIZE ──');
  hidden.forEach(i => console.log(`  [${i.index}] ${i.width}x${i.height}px  display=${i.display}  ${i.src.substring(0, 60)}`));

  await page.close();
  process.exit(0);
}

main().catch(err => { console.error(err.message); process.exit(1); });
