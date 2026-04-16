import axios from 'axios';
import { SERPAPI_KEY, SERPER_API_KEY } from '../config/settings';
import { SeoMetrics, KeywordEntry } from '../types';
import { createModuleLogger } from '../config/logger';

const log = createModuleLogger('SerpApiSeoExtractor');

// Average CTR by SERP position (industry standard estimates)
const CTR_BY_POSITION: Record<number, number> = {
  1: 0.32, 2: 0.18, 3: 0.11, 4: 0.08, 5: 0.06,
  6: 0.05, 7: 0.04, 8: 0.03, 9: 0.025, 10: 0.02,
};

interface RankingEntry {
  keyword: string;
  position: number;
}

/**
 * Replaces SeoExtractor (seoshope/Semrush scraping).
 *
 * Strategy:
 *  1. Generate N keywords from service + location
 *  2. Search each keyword once via SerpAPI (one call per keyword)
 *  3. Each SERP result is scanned for ALL domains at once — very efficient
 *  4. Build per-domain metrics: keyword rankings, traffic estimate, authority score
 *
 * Total API calls = number of keywords (NOT per domain),
 * so 15 keywords covers 5 domains with just 15 calls.
 */
export class SerpApiSeoExtractor {
  private service: string;
  private location: string;

  constructor(service: string = '', location: string = '') {
    this.service = service.toLowerCase().trim();
    this.location = location.toLowerCase().trim();
    if (SERPER_API_KEY) {
      log.info('Using Serper.dev for SERP lookups (2500 free/month)');
    } else if (SERPAPI_KEY) {
      log.info('Using SerpAPI for SERP lookups');
    } else {
      log.warn('No search API key set — set SERPER_API_KEY in .env (free at serper.dev)');
    }
  }

  // ─── Public: extract metrics for all domains in one efficient batch ──────────

  async extractAll(domains: string[]): Promise<SeoMetrics[]> {
    if (!SERPER_API_KEY && !SERPAPI_KEY) {
      log.warn('No search API key found — returning empty metrics. Set SERPER_API_KEY in .env');
      return domains.map((d) => this.emptyMetrics(d));
    }
    if (!domains.length) return [];

    const keywords = this.generateKeywords();
    log.info(`Searching ${keywords.length} keywords for ${domains.length} domains`);

    // domain → list of ranking entries
    const rankingsMap = new Map<string, RankingEntry[]>();
    for (const d of domains) rankingsMap.set(d, []);

    // One SerpAPI call per keyword — all domains extracted from the same result
    for (const keyword of keywords) {
      try {
        const results = await this.searchKeyword(keyword);
        for (const result of results) {
          const link: string = result.link || '';
          const pos: number = result.position || 99;
          for (const domain of domains) {
            if (this.domainMatchesLink(domain, link)) {
              rankingsMap.get(domain)!.push({ keyword, position: pos });
            }
          }
        }
        // Small delay to avoid rate-limiting
        await this.sleep(300);
      } catch (err: any) {
        log.warn(`SerpAPI search failed for "${keyword}": ${err.message}`);
      }
    }

    const metrics = domains.map((domain) => {
      const rankings = rankingsMap.get(domain) || [];
      return this.buildMetrics(domain, rankings);
    });

    log.info('SerpAPI extraction complete');
    return metrics;
  }

  // ─── Keyword generation ───────────────────────────────────────────────────────

  private generateKeywords(): string[] {
    const s = this.service;
    const l = this.location;
    const raw: string[] = [];

    if (s && l) {
      raw.push(`${s} in ${l}`);
      raw.push(`best ${s} in ${l}`);
      raw.push(`${s} ${l}`);
      raw.push(`top ${s} in ${l}`);
      raw.push(`${s} near me`);
      raw.push(`affordable ${s} in ${l}`);
      raw.push(`${s} services in ${l}`);
      raw.push(`${s} centre in ${l}`);
      raw.push(`${s} specialist in ${l}`);
      raw.push(`${s} near ${l}`);
    } else if (s) {
      raw.push(s);
      raw.push(`best ${s}`);
      raw.push(`${s} near me`);
      raw.push(`top ${s}`);
      raw.push(`${s} services`);
    } else if (l) {
      raw.push(`services in ${l}`);
      raw.push(`best services in ${l}`);
    }

    // Deduplicate and cap at 15 to stay within free-tier budget
    const unique = [...new Set(raw.map((k) => k.toLowerCase()))].slice(0, 15);
    log.info(`Generated ${unique.length} keywords: ${unique.join(' | ')}`);
    return unique;
  }

  // ─── Search call: Serper.dev preferred, SerpAPI fallback ─────────────────────

  private async searchKeyword(keyword: string): Promise<any[]> {
    if (SERPER_API_KEY) {
      return this.searchViaSerper(keyword);
    }
    return this.searchViaSerpApi(keyword);
  }

  /** Serper.dev — 2500 free searches/month, no credit card needed */
  private async searchViaSerper(keyword: string): Promise<any[]> {
    const resp = await axios.post(
      'https://google.serper.dev/search',
      { q: keyword, gl: 'in', hl: 'en', num: 20 },
      {
        headers: { 'X-API-KEY': SERPER_API_KEY, 'Content-Type': 'application/json' },
        timeout: 20000,
      }
    );
    // Serper returns { organic: [{ title, link, position, ... }] }
    const organic = resp.data?.organic || [];
    return organic.map((r: any) => ({ link: r.link, position: r.position }));
  }

  /** SerpAPI — legacy fallback */
  private async searchViaSerpApi(keyword: string): Promise<any[]> {
    const resp = await axios.get('https://serpapi.com/search', {
      params: {
        engine: 'google',
        q: keyword,
        api_key: SERPAPI_KEY,
        num: 20,
        gl: 'in',
        hl: 'en',
        no_cache: false,
      },
      timeout: 20000,
    });
    return resp.data?.organic_results || [];
  }

  // ─── Domain matching ──────────────────────────────────────────────────────────

  /**
   * Normalise a domain string and check if it appears in a result URL.
   * Handles: www prefix, trailing slashes, subdomains.
   */
  private domainMatchesLink(domain: string, link: string): boolean {
    // Normalise domain: strip https?://, www., trailing slash
    const clean = domain
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/\/$/, '')
      .toLowerCase();

    // Normalise link
    const cleanLink = link
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .toLowerCase();

    return cleanLink === clean || cleanLink.startsWith(clean + '/') || cleanLink.startsWith(clean + '?');
  }

  // ─── Metrics builder ──────────────────────────────────────────────────────────

  private buildMetrics(domain: string, rankings: RankingEntry[]): SeoMetrics {
    if (!rankings.length) {
      log.info(`No rankings found for ${domain}`);
      return this.emptyMetrics(domain);
    }

    // Deduplicate: keep best (lowest) position per keyword
    const bestPerKeyword = new Map<string, RankingEntry>();
    for (const r of rankings) {
      const existing = bestPerKeyword.get(r.keyword);
      if (!existing || r.position < existing.position) {
        bestPerKeyword.set(r.keyword, r);
      }
    }

    const unique = [...bestPerKeyword.values()].sort((a, b) => a.position - b.position);
    const top10 = unique.filter((r) => r.position <= 10);

    // Top keywords for report (max 10, best positions first)
    const topKeywords: KeywordEntry[] = unique.slice(0, 10).map((r) => ({
      keyword: r.keyword,
      position: r.position,
      volume: 0,  // SerpAPI doesn't provide search volume
      intent: this.classifyIntent(r.keyword),
      opportunity: this.classifyOpportunity(r.position),
    }));

    // Estimate organic traffic using position-based CTR
    // Conservative average monthly volume per keyword: 500
    const AVG_VOLUME = 500;
    const estimatedTraffic = top10.reduce((sum, r) => {
      const ctr = CTR_BY_POSITION[r.position] ?? 0.01;
      return sum + Math.round(AVG_VOLUME * ctr);
    }, 0);

    // Authority score: derived from ranking signals (0-100 scale)
    const authorityScore = this.calcAuthorityScore(unique);

    log.info(
      `${domain}: ${unique.length} keywords ranked, top10=${top10.length}, traffic≈${estimatedTraffic}, authority≈${authorityScore}`
    );

    return {
      domain,
      authority_score: authorityScore,
      organic_traffic: estimatedTraffic,
      organic_keywords: unique.length,
      backlinks: 0,   // Not available via SerpAPI
      top_keywords: topKeywords,
      top_10_keywords_count: top10.length,
    };
  }

  /**
   * Authority score formula (0-100):
   *  - Up to 50 pts from number of top-10 keywords
   *  - Up to 30 pts from average position quality
   *  - Up to 20 pts from total keyword count
   */
  private calcAuthorityScore(rankings: RankingEntry[]): number {
    if (!rankings.length) return 0;
    const top10Count = rankings.filter((r) => r.position <= 10).length;
    const avgPos = rankings.reduce((s, r) => s + r.position, 0) / rankings.length;
    const posScore = Math.max(0, 30 - avgPos * 1.5);     // better avg pos = higher score
    const kwScore = Math.min(top10Count * 5, 50);         // 10 top-10 keywords = 50pts
    const totalScore = Math.min(rankings.length * 2, 20); // total keyword breadth
    return Math.min(Math.round(kwScore + posScore + totalScore), 100);
  }

  /**
   * Classify keyword search intent based on common signal words.
   * Commercial  → buy/price/cost/service/clinic/centre/shop
   * Transactional → near me/book/hire/order/get/find
   * Navigational → brand name / login / contact
   * Informational → how/what/why/tips/guide/best (informational)
   */
  private classifyIntent(keyword: string): KeywordEntry['intent'] {
    const kw = keyword.toLowerCase();
    const transactional = ['near me', 'book', 'hire', 'order', 'get ', 'find ', 'appointment', 'contact', 'call'];
    const commercial    = ['price', 'cost', 'fee', 'rate', 'cheap', 'affordable', 'best ', 'top ', 'service', 'clinic', 'centre', 'center', 'shop', 'store', 'dealer'];
    const informational = ['how ', 'what ', 'why ', 'when ', 'guide', 'tips', 'benefit', 'effect', 'type', 'vs ', 'difference'];
    if (transactional.some(t => kw.includes(t))) return 'Transactional';
    if (commercial.some(c => kw.includes(c))) return 'Commercial';
    if (informational.some(i => kw.includes(i))) return 'Informational';
    return 'Navigational';
  }

  /**
   * Classify ranking opportunity based on position.
   * Positions 1-3   → already ranking well (Low new opportunity)
   * Positions 4-10  → High (just outside top 3, easy wins)
   * Positions 11-20 → Very High (page 2, quick win with optimization)
   * Positions 21-30 → Medium
   * Positions 31+   → Low
   */
  private classifyOpportunity(position: number): KeywordEntry['opportunity'] {
    if (position <= 3)  return 'Low';
    if (position <= 10) return 'High';
    if (position <= 20) return 'Very High';
    if (position <= 30) return 'Medium';
    return 'Low';
  }

  private emptyMetrics(domain: string): SeoMetrics {
    return {
      domain,
      authority_score: 0,
      organic_traffic: 0,
      organic_keywords: 0,
      backlinks: 0,
      top_keywords: [],
      top_10_keywords_count: 0,
    };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
