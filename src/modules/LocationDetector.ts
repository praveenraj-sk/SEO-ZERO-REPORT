import axios from 'axios';
import { URL } from 'url';
import { createModuleLogger } from '../config/logger';
import { SERPAPI_KEY } from '../config/settings';

const log = createModuleLogger('LocationDetector');

const LOCATION_PATH_HINTS = [
  'location', 'locations', 'branches', 'branch', 'centers', 'centre',
  'center', 'stores', 'store', 'office', 'offices', 'near-me',
  'areas', 'service-areas', 'service-area', 'serving', 'we-serve',
];

interface LocationPage {
  url: string;
  title: string;
  detection: string;
}

interface LocationResult {
  pages: LocationPage[];
  total_indexed: number;
  location_page_count: number;
}

export class LocationDetector {
  private domains: string[];
  private location: string;

  constructor(domains: string[], location: string = '') {
    this.domains = domains;
    this.location = location;
    if (!SERPAPI_KEY) log.warn('SERPAPI_KEY is not set. Location detection will fail.');
  }

  private async fetchIndexedPages(domain: string): Promise<{ url: string; title: string }[]> {
    const allPages: { url: string; title: string }[] = [];
    let start = 0;

    while (start < 50) {
      try {
        const resp = await axios.get('https://serpapi.com/search', {
          params: { engine: 'google', q: `site:${domain}`, api_key: SERPAPI_KEY, start, num: 10 },
          timeout: 30000,
        });
        const organic = resp.data.organic_results || [];
        if (!organic.length) break;

        for (const r of organic) {
          allPages.push({ url: r.link || '', title: r.title || '' });
        }
        start += 10;
      } catch (err: any) {
        log.error(`Error fetching pages for ${domain}: ${err.message}`);
        break;
      }
    }
    return allPages;
  }

  private getPathSegments(url: string): string[] {
    try {
      const path = new URL(url).pathname.replace(/^\/|\/$/g, '');
      if (!path) return [];
      return path.split('/').map((s) => s.toLowerCase().replace(/_/g, '-'));
    } catch { return []; }
  }

  private findLocationPagesByUrl(pages: { url: string; title: string }[]): LocationPage[] {
    const locationPages: LocationPage[] = [];
    const seen = new Set<string>();

    for (const page of pages) {
      const segments = this.getPathSegments(page.url);
      for (const seg of segments) {
        if (LOCATION_PATH_HINTS.includes(seg) && !seen.has(page.url)) {
          locationPages.push({ url: page.url, title: page.title, detection: `URL contains /${seg}/` });
          seen.add(page.url);
          break;
        }
      }
    }
    return locationPages;
  }

  private async findLocationPagesByQuery(domain: string): Promise<LocationPage[]> {
    const locationPages: LocationPage[] = [];
    const seen = new Set<string>();

    const queries: string[] = [];
    if (this.location) queries.push(`site:${domain} ${this.location}`);
    queries.push(`site:${domain} intitle:"location" OR intitle:"branch" OR intitle:"near" OR intitle:"area"`);

    for (const query of queries) {
      try {
        const resp = await axios.get('https://serpapi.com/search', {
          params: { engine: 'google', q: query, api_key: SERPAPI_KEY, num: 10 },
          timeout: 30000,
        });
        const organic = resp.data.organic_results || [];
        for (const r of organic) {
          const url = r.link || '';
          if (url && !seen.has(url)) {
            locationPages.push({ url, title: r.title || '', detection: `Google matched for: ${query}` });
            seen.add(url);
          }
        }
      } catch (err: any) {
        log.error(`Error querying '${query}': ${err.message}`);
      }
    }
    return locationPages;
  }

  async detectAll(): Promise<Record<string, LocationResult>> {
    if (!SERPAPI_KEY) {
      log.warn('No SerpAPI key. Returning empty location data.');
      const empty: Record<string, LocationResult> = {};
      for (const d of this.domains) empty[d] = { pages: [], total_indexed: 0, location_page_count: 0 };
      return empty;
    }

    const results: Record<string, LocationResult> = {};
    for (const domain of this.domains) {
      log.info(`Scanning ${domain} for location pages...`);
      const allPages = await this.fetchIndexedPages(domain);
      log.info(`  ${allPages.length} total indexed pages`);

      const urlMatches = this.findLocationPagesByUrl(allPages);
      const queryMatches = await this.findLocationPagesByQuery(domain);

      const seen = new Set<string>();
      const combined: LocationPage[] = [];
      for (const p of [...urlMatches, ...queryMatches]) {
        if (!seen.has(p.url)) { combined.push(p); seen.add(p.url); }
      }

      results[domain] = { pages: combined, total_indexed: allPages.length, location_page_count: combined.length };

      if (combined.length) {
        log.info(`  ${combined.length} location-targeted pages detected`);
      } else {
        log.info('  No dedicated location pages detected');
      }
    }
    return results;
  }
}
