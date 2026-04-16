import 'dotenv/config';
import { OnPageAnalyzer } from './src/modules/OnPageAnalyzer';

const domains = ['aachiglobalschool.com', 'dibber.in'];

async function main() {
  console.log('\n========================================');
  console.log('  SECTION 4: On-Page Analysis Test');
  console.log('========================================\n');

  const analyzer = new OnPageAnalyzer(domains);
  const results = await analyzer.analyzeAll();

  for (const domain of domains) {
    const r = results[domain];
    console.log(`\n--- ${domain} ---`);
    console.log(`  Total Images:     ${r.total_images}`);
    console.log(`  Missing Alt:      ${r.missing_alt}`);
    console.log(`  Large Images:     ${r.large_images} (>100KB)`);
    console.log(`  Max Image Size:   ${r.max_image_size_kb} KB`);
    console.log(`  Image Formats:    ${r.image_formats.join(', ') || 'none'}`);
    console.log(`  Has Schema:       ${r.has_schema}`);
    console.log(`  Schema Types:     ${r.schema_types.join(', ') || 'none'}`);
    console.log(`  Blog Count:       ${r.blog_count}`);
  }

  console.log('\n========================================\n');
  process.exit(0);
}

main().catch((err) => {
  console.error('Test failed:', err.message);
  process.exit(1);
});
