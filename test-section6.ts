import 'dotenv/config';
import { PlatformDetector } from './src/modules/PlatformDetector';

const domains = [
  'aachiglobalschool.com',
  'dibber.in',
  'chennaipublicschool.com',
  'shraddhaacademy.com',
  'sharanalayaschool.com',
];

async function main() {
  console.log('\n========================================');
  console.log('  SECTION 6: Platform Detection Test');
  console.log('========================================\n');

  const detector = new PlatformDetector(domains);
  const results = await detector.detectAll();

  for (const domain of domains) {
    console.log(`  ${domain}: ${results[domain]}`);
  }

  console.log('\n========================================\n');
  process.exit(0);
}

main().catch((err) => {
  console.error('Test failed:', err.message);
  process.exit(1);
});
