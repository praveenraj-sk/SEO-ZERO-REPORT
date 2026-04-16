import axios from 'axios';
import { createModuleLogger } from '../config/logger';
import { SERPAPI_KEY } from '../config/settings';

const log = createModuleLogger('SerpDiscovery');

const DIRECTORY_BLACKLIST = [
  'justdial.com', 'sulekha.com', 'practo.com', 'indiamart.com',
  'mouthshut.com', 'yelp.com', 'yellowpages.com', 'urbanclap.com',
  'urbancompany.com', 'facebook.com', 'instagram.com', 'linkedin.com',
  'pinterest.com', 'twitter.com', 'youtube.com', 'jdmagicbox.com',
  'tripadvisor.in', 'zomato.com', 'swiggy.com', 'magicbricks.com',
  '99acres.com', 'myntra.com', 'flipkart.com', 'amazon.in',
];

export class SerpDiscovery {
  private keywords: string[];
  private maxCompetitors: number;

  constructor(keywords: string[], maxCompetitors: number = 5) {
    this.keywords = keywords;
    this.maxCompetitors = maxCompetitors;
    if (!SERPAPI_KEY) log.warn('SERPAPI_KEY is not set. SERP Discovery will fail.');
  }

  private isValidCompetitor(domain: string): boolean {
    return !DIRECTORY_BLACKLIST.some((b) => domain.toLowerCase().includes(b));
  }

  async discover(): Promise<string[]> {
    if (!SERPAPI_KEY) {
      log.warn('No SerpAPI key. Returning mock competitor data.');
      return ['example-preschool.com', 'chennaikids.in', 'bestmontessori.co.in'];
    }

    const competitors = new Set<string>();

    for (const keyword of this.keywords) {
      if (competitors.size >= this.maxCompetitors) break;

      try {
        const resp = await axios.get('https://serpapi.com/search', {
          params: {
            engine: 'google', q: keyword,
            google_domain: 'google.co.in', gl: 'in', hl: 'en',
            api_key: SERPAPI_KEY, num: 10,
          },
          timeout: 30000,
        });

        const organicResults = resp.data.organic_results || [];
        for (const result of organicResults) {
          const link = result.link || '';
          const domain = link.split('//').pop()?.split('/')[0]?.replace('www.', '') || '';
          if (domain && this.isValidCompetitor(domain)) {
            competitors.add(domain);
          }
          if (competitors.size >= this.maxCompetitors) break;
        }
      } catch (err: any) {
        log.error(`Error fetching results for '${keyword}': ${err.message}`);
      }
    }

    log.info(`Discovered ${competitors.size} competitors`);
    return Array.from(competitors);
  }
}
