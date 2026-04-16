import 'dotenv/config';
import { PageIndexer } from './src/modules/PageIndexer';

const domains = ['aachiglobalschool.com', 'dibber.in'];

async function main() {
  console.log(`\n=== Testing Section 2: Indexed Pages ===`);
  console.log(`Domains: ${domains.join(', ')}\n`);

  const indexer = new PageIndexer(domains);

  // Method 1: SerpAPI
  console.log('--- SerpAPI Method ---');
  const serpapiResults = await indexer.countAllSerpapi();
  for (const [domain, count] of Object.entries(serpapiResults)) {
    console.log(`  ${domain}: ${count} indexed pages`);
  }

  // Method 2: Google Browser
  console.log('\n--- Google Browser Method ---');
  const browserResults = await indexer.countAllBrowser();
  for (const [domain, count] of Object.entries(browserResults)) {
    console.log(`  ${domain}: ${count} indexed pages`);
  }

  // Compare
  console.log('\n--- Comparison ---');
  for (const domain of domains) {
    console.log(`  ${domain}: SerpAPI=${serpapiResults[domain]} | Browser=${browserResults[domain]}`);
  }

  console.log('\n=== Done ===\n');
  process.exit(0);
}

main().catch((err) => {
  console.error('Test failed:', err.message);
  process.exit(1);
});
