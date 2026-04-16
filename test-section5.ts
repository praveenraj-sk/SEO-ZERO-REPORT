import 'dotenv/config';
import { SiteInfoDetector } from './src/modules/SiteInfoDetector';

const domains = [
  'aachiglobalschool.com',
  'dibber.in',
  'chennaipublicschool.com',
  'shraddhaacademy.com',
  'sharanalayaschool.com',
];
const location = 'chennai';

async function main() {
  console.log('\n========================================');
  console.log('  SECTION 5: Site Info Test');
  console.log('========================================\n');

  // SiteInfoDetector (business name + location pages via sitemap)
  console.log('--- SiteInfoDetector (Sitemap-based) ---');
  const siteInfo = new SiteInfoDetector(domains, location);
  const siteResults = await siteInfo.detectAll();

  for (const domain of domains) {
    const r = siteResults[domain];
    console.log(`\n  ${domain}:`);
    console.log(`    Business Name:    ${r.business_name}`);
    console.log(`    Location Pages:   ${r.location_target.count}`);
    console.log(`    Description:      ${r.location_target.description}`);
    if (r.location_target.matched_areas?.length) {
      console.log(`    Matched Areas:    ${r.location_target.matched_areas.join(', ')}`);
    }
    if (r.location_target.matched_urls?.length) {
      console.log(`    URLs:`);
      for (const url of r.location_target.matched_urls) {
        console.log(`      - ${url}`);
      }
    }
  }

  console.log('\n========================================\n');
  process.exit(0);
}

main().catch((err) => {
  console.error('Test failed:', err.message);
  process.exit(1);
});
