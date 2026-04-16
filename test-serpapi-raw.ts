import 'dotenv/config';
import axios from 'axios';
import { writeFileSync } from 'fs';

const domain = 'dibber.in';
const SERPAPI_KEY = process.env.SERPAPI_KEY;

async function main() {
  console.log(`Fetching SerpAPI result for site:${domain}...`);

  const resp = await axios.get('https://serpapi.com/search', {
    params: {
      engine: 'google',
      q: `site:${domain}`,
      api_key: SERPAPI_KEY,
      num: 10,
      filter: 0,
    },
    timeout: 30000,
  });

  writeFileSync('serpapi-dibber-raw.json', JSON.stringify(resp.data, null, 2));
  console.log('Saved to serpapi-dibber-raw.json');

  const total = resp.data?.search_information?.total_results || 0;
  console.log(`Total results: ${total}`);
}

main().catch(err => { console.error(err.message); process.exit(1); });
