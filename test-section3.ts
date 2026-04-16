import 'dotenv/config';
import { WebVitals } from './src/modules/WebVitals';

const domains = ['aachiglobalschool.com', 'dibber.in'];

async function main() {
  console.log('\n========================================');
  console.log('  SECTION 3: Core Web Vitals Test');
  console.log('========================================\n');

  const wv = new WebVitals(domains);
  const results = await wv.analyzeAll();

  for (const domain of domains) {
    const r = results[domain];
    console.log(`\n--- ${domain} ---`);
    for (const device of ['mobile', 'desktop'] as const) {
      const d = r[device];
      console.log(`  ${device.toUpperCase()}:`);
      console.log(`    Performance Score: ${d.score}/100`);
      console.log(`    FCP:    ${d.fcp}`);
      console.log(`    LCP:    ${d.lcp}`);
      console.log(`    CLS:    ${d.cls}`);
      console.log(`    TBT:    ${d.tbt}`);
      console.log(`    Speed:  ${d.speed_index}`);
    }
  }

  console.log('\n========================================\n');
  process.exit(0);
}

main().catch((err) => {
  console.error('Test failed:', err.message);
  process.exit(1);
});
