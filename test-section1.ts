import 'dotenv/config';
import { SeoExtractor } from './src/modules/SeoExtractor';

const domains = ['aachiglobalschool.com', 'dibber.in'];

async function main() {
  console.log(`\n=== Testing Section 1: SEO Authority ===`);
  console.log(`Domains: ${domains.join(', ')}\n`);

  const extractor = new SeoExtractor('chennai', '');
  const results = await extractor.extract(domains);

  for (const r of results) {
    console.log(`\n--- Results for ${r.domain} ---`);
    console.log(`Authority Score : ${r.authority_score}`);
    console.log(`Organic Traffic : ${r.organic_traffic}`);
    console.log(`Backlinks       : ${r.backlinks}`);
    console.log(`Top 10 KW Count : ${r.top_10_keywords_count}`);
    console.log(`\nTop Keywords (${r.top_keywords.length} total):`);
    for (const kw of r.top_keywords) {
      console.log(`  - "${kw.keyword}" | Volume: ${kw.volume} | Position: ${kw.position}`);
    }
  }

  console.log('\n=== Done ===\n');
  process.exit(0);
}

main().catch((err) => {
  console.error('Test failed:', err.message);
  process.exit(1);
});
