import 'dotenv/config';
import { GbpAnalyzer } from './src/modules/GbpAnalyzer';

const domains = [
  'aachiglobalschool.com',
  'dibber.in',
];
const businessNames: Record<string, string> = {
  'aachiglobalschool.com': 'Aachi Global School',
  'dibber.in': 'Dibber India',
};
const location = 'chennai';

function printResults(results: Record<string, any>) {
  for (const domain of domains) {
    const r = results[domain];
    console.log(`\n  ${domain}:`);
    console.log(`    Has GBP:         ${r.has_gbp}`);
    console.log(`    Display Name:    ${r.display_name || 'N/A'}`);
    console.log(`    Rating:          ${r.rating}`);
    console.log(`    Review Count:    ${r.review_count}`);
    console.log(`    Photos Total:    ${r.photo_count}`);
    console.log(`    Owner Photos:    ${r.owner_photos}`);
    console.log(`    Customer Photos: ${r.customer_photos}`);
    console.log(`    About Text:      ${r.about_text || 'N/A'}`);
    console.log(`    Maps URL:        ${r.google_maps_url || 'N/A'}`);
    if (r.review_details && r.review_details.length > 0) {
      console.log(`    Reviews:`);
      for (const rev of r.review_details) {
        console.log(`      - [${rev.rating}★] ${rev.author} (${rev.relative_time}): ${rev.text.substring(0, 100)}...`);
      }
    } else {
      console.log(`    Reviews:         None`);
    }
  }
}

async function main() {
  const analyzer = new GbpAnalyzer(domains, businessNames, location);

  console.log('\n========================================');
  console.log('  SECTION 7: GBP — Google Places API');
  console.log('========================================');
  const apiResults = await analyzer.analyzeAllViaApi();
  printResults(apiResults);

  console.log('\n========================================\n');
  process.exit(0);
}

main().catch((err) => {
  console.error('Test failed:', err.message);
  process.exit(1);
});
