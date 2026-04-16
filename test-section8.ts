import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { getDummyProcessedData, getDummyInsights } from './src/modules/DummyProvider';
import { DataProcessor } from './src/modules/DataProcessor';
import { InsightEngine } from './src/modules/InsightEngine';
import { ReportGenerator } from './src/modules/ReportGenerator';
import { BusinessData, RawCompetitorEntry } from './src/types';

const businessData: BusinessData = {
  business_name: 'Aachi Global School',
  service: 'school',
  location: 'chennai',
  website: 'aachiglobalschool.com',
  competitors: ['dibber.in', 'chennaipublicschool.com'],
};

// Test 1: Dummy data path
console.log('\n========================================');
console.log('  SECTION 8: Dummy Data — Scores & Insights');
console.log('========================================');

const dummyProcessed = getDummyProcessedData(businessData);
const dummyInsights = getDummyInsights(dummyProcessed, businessData);

for (const comp of dummyProcessed.competitors) {
  console.log(`\n  ${comp.domain}:`);
  console.log(`    SEO Score:   ${comp.seo_score}/10 (${comp.seo_status})`);
  console.log(`    Authority:   ${comp.authority_score}`);
  console.log(`    Traffic:     ${comp.organic_traffic_display}`);
  console.log(`    Image Risk:  ${comp.image_risk}`);
  console.log(`    Platform:    ${comp.platform}`);
}

console.log(`\n  Market Baseline:`);
console.log(`    Avg Authority:  ${dummyProcessed.market_baseline.avg_authority.toFixed(1)}`);
console.log(`    Avg Traffic:    ${dummyProcessed.market_baseline.avg_traffic.toFixed(0)}`);
console.log(`    Avg Backlinks:  ${dummyProcessed.market_baseline.avg_backlinks.toFixed(0)}`);

console.log(`\n  Insights:`);
console.log(`    Authority:  ${dummyInsights.authority_analysis}`);
console.log(`    Traffic:    ${dummyInsights.traffic_analysis}`);

// Test 2: Real-like data through DataProcessor + InsightEngine
console.log('\n========================================');
console.log('  SECTION 8: Simulated Real Data — Scores');
console.log('========================================');

const rawData: RawCompetitorEntry[] = [
  {
    domain: 'aachiglobalschool.com',
    authority_score: 12,
    organic_traffic: 250,
    backlinks: 45,
    top_keywords: [
      { keyword: 'aachi global school', position: 1, volume: 320 },
      { keyword: 'best school anna nagar', position: 8, volume: 150 },
    ],
    top_10_keywords_count: 5,
    indexed_pages: 35,
    web_vitals: {
      mobile: { score: 42, fcp: '3.2 s', lcp: '5.1 s', cls: '0.15', tbt: '450 ms', speed_index: '4.8 s' },
      desktop: { score: 78, fcp: '1.1 s', lcp: '2.2 s', cls: '0.05', tbt: '120 ms', speed_index: '2.1 s' },
    },
    onpage: {
      total_images: 30, missing_alt: 18, large_images: 8,
      max_image_size_kb: 1200, image_formats: ['JPG', 'PNG'],
      has_schema: false, schema_types: [], blog_count: 0,
    },
    platform: 'Custom HTML',
    business_name: 'Aachi Global School',
    location_target: { count: 0, description: 'No location pages detected.' },
    gbp: {
      has_gbp: true, rating: 0, review_count: 0,
      top_reviews: [], review_details: [], about_text: '', recent_posts: [],
      photo_count: 10, owner_photos: 10, customer_photos: 0,
      display_name: 'Aachi Global School | Main Campus', google_maps_url: '',
    },
  },
  {
    domain: 'dibber.in',
    authority_score: 28,
    organic_traffic: 1200,
    backlinks: 320,
    top_keywords: [
      { keyword: 'dibber preschool', position: 1, volume: 480 },
      { keyword: 'best preschool chennai', position: 3, volume: 600 },
      { keyword: 'international preschool sholinganallur', position: 2, volume: 200 },
    ],
    top_10_keywords_count: 12,
    indexed_pages: 85,
    web_vitals: {
      mobile: { score: 65, fcp: '2.1 s', lcp: '3.5 s', cls: '0.08', tbt: '280 ms', speed_index: '3.2 s' },
      desktop: { score: 92, fcp: '0.8 s', lcp: '1.5 s', cls: '0.02', tbt: '50 ms', speed_index: '1.1 s' },
    },
    onpage: {
      total_images: 45, missing_alt: 5, large_images: 2,
      max_image_size_kb: 350, image_formats: ['JPG', 'WebP'],
      has_schema: true, schema_types: ['Organization', 'LocalBusiness'], blog_count: 15,
    },
    platform: 'WordPress',
    business_name: 'Dibber India',
    location_target: { count: 5, description: 'Location pages for Chennai branches.' },
    gbp: {
      has_gbp: true, rating: 5, review_count: 26,
      top_reviews: ['Great preschool!', 'Excellent teachers.', 'Amazing environment.'],
      review_details: [
        { author: 'Muthu Raman', rating: 5, text: 'Great preschool experience!', relative_time: '3 weeks ago' },
        { author: 'Aishwariya', rating: 5, text: 'Excellent teachers and care.', relative_time: '2 months ago' },
      ],
      about_text: '', recent_posts: [],
      photo_count: 10, owner_photos: 10, customer_photos: 0,
      display_name: 'Dibber International Preschools', google_maps_url: '',
    },
  },
];

const processor = new DataProcessor(rawData);
const processedData = processor.process();

for (const comp of processedData.competitors) {
  console.log(`\n  ${comp.domain}:`);
  console.log(`    SEO Score:   ${comp.seo_score}/10 (${comp.seo_status})`);
  console.log(`    Authority:   ${comp.authority_score}`);
  console.log(`    Traffic:     ${comp.organic_traffic_display}`);
  console.log(`    Image Risk:  ${comp.image_risk}`);
}

const insightEngine = new InsightEngine(processedData, 'aachiglobalschool.com');
const insights = insightEngine.generate();

console.log(`\n  GBP Insights:`);
for (const [domain, insight] of Object.entries(insights.competitor_insights)) {
  console.log(`\n  ${domain}:`);
  for (const [key, value] of Object.entries(insight.gbp_insights)) {
    console.log(`    [${key}] ${value}`);
  }
}

// Test 3: Render HTML report
console.log('\n========================================');
console.log('  SECTION 8: Rendering Report HTML');
console.log('========================================');

const reportGen = new ReportGenerator(businessData, processedData, insights);
const html = reportGen.renderHtml();

const outputPath = path.join(__dirname, 'output', 'test-section8-report.html');
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, html, 'utf-8');
console.log(`  Report saved to: ${outputPath}`);
console.log(`  Report size: ${(html.length / 1024).toFixed(1)} KB`);

console.log('\n========================================\n');
process.exit(0);
