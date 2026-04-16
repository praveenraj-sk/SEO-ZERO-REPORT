// Quick test: run OnPageAnalyzer for a single domain and print full results
import { OnPageAnalyzer } from './src/modules/OnPageAnalyzer';

const DOMAIN = 'stylewellinteriordesign.com';

async function run() {
  console.log('='.repeat(70));
  console.log(`ON-PAGE ANALYSIS (OnPageAnalyzer.ts): ${DOMAIN}`);
  console.log('='.repeat(70));

  const analyzer = new OnPageAnalyzer([DOMAIN]);
  const results = await analyzer.analyzeAll();
  const r = results[DOMAIN];

  console.log('\n' + '='.repeat(70));
  console.log('FINAL RESULTS');
  console.log('='.repeat(70));
  console.log(`Total images:      ${r.total_images}`);
  console.log(`Missing alt text:  ${r.missing_alt}`);
  console.log(`Large images:      ${r.large_images} (over 100KB)`);
  console.log(`Max image size:    ${r.max_image_size_kb}KB`);
  console.log(`Image formats:     ${r.image_formats.join(', ')}`);
  console.log(`Has schema:        ${r.has_schema}`);
  console.log(`Schema types:      ${r.schema_types.join(', ') || 'none'}`);
  console.log(`Blog count:        ${r.blog_count}`);
  console.log('='.repeat(70));
}

run().catch(e => console.error('FATAL:', e.message));
