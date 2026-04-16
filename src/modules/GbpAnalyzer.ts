import { BrowserContext, Page } from 'playwright';
import axios from 'axios';
import { createModuleLogger } from '../config/logger';
import { browserService } from '../services/BrowserService';
import { GOOGLE_PLACES_API_KEY } from '../config/settings';
import { GbpResult, GbpReviewDetail } from '../types';
import { randomDelay } from '../utils/delay';

const log = createModuleLogger('GBPAnalyzer');

const EMPTY_GBP: GbpResult = {
  has_gbp: false, rating: 0, review_count: 0,
  top_reviews: [], review_details: [], about_text: '', recent_posts: [],
  photo_count: 0, owner_photos: 0, customer_photos: 0,
  display_name: '', google_maps_url: '',
};

export class GbpAnalyzer {
  private domains: string[];
  private businessNames: Record<string, string>;
  private location: string;
  private mapsUrls: Record<string, string>;

  constructor(domains: string[], businessNames: Record<string, string> = {}, location: string = '', mapsUrls: Record<string, string> = {}) {
    this.domains = domains;
    this.businessNames = businessNames;
    this.location = location.trim();
    this.mapsUrls = mapsUrls;
  }

  // Follow a Google Maps share link and extract the Place ID from the final URL
  private async resolvePlaceId(mapsUrl: string): Promise<string | null> {
    try {
      const resp = await axios.get(mapsUrl, {
        maxRedirects: 10,
        timeout: 10000,
        validateStatus: () => true,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SEOBot/1.0)' },
      });
      const finalUrl: string = (resp.request as any)?.res?.responseUrl || mapsUrl;
      log.info(`  [API] Resolved Maps URL: ${finalUrl.substring(0, 120)}`);

      // Place IDs start with ChIJ and appear as !1s<id> in the data parameter
      const match = finalUrl.match(/[!,]1s(ChIJ[^!,&%]+)/);
      if (match) return decodeURIComponent(match[1]);
    } catch (err: any) {
      log.warn(`  [API] Could not resolve Maps URL: ${err.message}`);
    }
    return null;
  }

  // Fetch full GBP data directly using a known Place ID — skips text search entirely
  private async fetchPlaceDirectly(placeId: string): Promise<any | null> {
    try {
      const resp = await axios.get(
        `https://places.googleapis.com/v1/places/${placeId}`,
        {
          headers: {
            'X-Goog-Api-Key': GOOGLE_PLACES_API_KEY,
            'X-Goog-FieldMask': 'id,displayName,websiteUri,rating,userRatingCount,editorialSummary,photos,googleMapsUri,reviews',
          },
          timeout: 15000,
        },
      );
      return resp.data || null;
    } catch (err: any) {
      log.warn(`  [API] Direct place fetch failed for ${placeId}: ${err.message}`);
      return null;
    }
  }

  private async analyzeGbp(context: BrowserContext, domain: string): Promise<GbpResult> {
    const result: GbpResult = { ...EMPTY_GBP, top_reviews: [], review_details: [], recent_posts: [] };
    const businessName = this.businessNames[domain] || domain.split('.')[0];
    const searchQuery = this.location ? `${businessName} ${this.location}` : businessName;

    const page = await context.newPage();
    try {
      const mapsUrl = `https://www.google.com/maps/search/${searchQuery.replace(/ /g, '+')}`;
      log.info(`  Searching GBP: ${searchQuery}`);
      await page.goto(mapsUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await randomDelay(4000, 6000);

      try {
        await page.waitForSelector('h1, div[role="feed"]', { timeout: 10000 });
      } catch { /* ignore */ }

      // Check if on results list
      const h1 = page.locator('h1').first();
      const h1Text = await h1.count() > 0 ? await h1.innerText() : '';
      const onResults = h1Text.toLowerCase().includes('result');

      if (onResults) {
        const articles = page.locator('div[role="feed"] div[role="article"]');
        let clicked = false;

        const articleCount = await articles.count();
        for (let idx = 0; idx < articleCount; idx++) {
          const article = articles.nth(idx);

          // Skip sponsored
          if (await article.locator('h1[aria-label="Sponsored"]').count() > 0) {
            log.info(`    Skipping sponsored result #${idx}`);
            continue;
          }

          // Extract rating from article star label
          const star = article.locator('span[role="img"][aria-label*="star"]');
          if (await star.count() > 0) {
            const starLabel = (await star.first().getAttribute('aria-label')) || '';
            const ratingMatch = starLabel.match(/([\d.]+)\s*star/);
            const reviewMatch = starLabel.match(/(\d[\d,]*)\s*[Rr]eview/);
            if (ratingMatch) result.rating = parseFloat(ratingMatch[1]);
            if (reviewMatch) result.review_count = parseInt(reviewMatch[1].replace(/,/g, ''));
          }

          // Click organic result
          try {
            const link = article.locator('a').first();
            if (await link.count() > 0) {
              await link.click();
              await randomDelay(3000, 5000);
              clicked = true;
              log.info(`    Clicked organic result #${idx}`);
              break;
            }
          } catch { continue; }
        }

        if (!clicked) {
          log.warn(`No organic GBP result found for ${domain}`);
          await page.close();
          return result;
        }
      }

      result.has_gbp = true;

      // Reviews tab
      const reviewsTab = page.locator('button[aria-label*="Reviews"]');
      if (await reviewsTab.count() > 0) {
        log.info('    Found Reviews tab, clicking...');
        await reviewsTab.first().click();
        await randomDelay(2000, 4000);

        if (result.rating === 0) {
          try {
            const zkp = page.locator('span.ZkP5Je[aria-label*="star"]');
            if (await zkp.count() > 0) {
              const label = (await zkp.first().getAttribute('aria-label')) || '';
              const rMatch = label.match(/([\d.]+)\s*star/);
              const revMatch = label.match(/(\d[\d,]*)\s*[Rr]eview/);
              if (rMatch) result.rating = parseFloat(rMatch[1]);
              if (revMatch) result.review_count = parseInt(revMatch[1].replace(/,/g, ''));
            }
          } catch { /* ignore */ }

          if (result.rating === 0) {
            try {
              const ce = page.locator('span.ceNzKf[aria-label*="star"]');
              if (await ce.count() > 0) {
                const label = (await ce.first().getAttribute('aria-label')) || '';
                const match = label.match(/([\d.]+)\s*star/);
                if (match) result.rating = parseFloat(match[1]);
              }
            } catch { /* ignore */ }
          }
        }

        // Top 3 reviews
        try {
          const reviewTexts = page.locator('span.wiI7pd');
          const count = Math.min(await reviewTexts.count(), 3);
          for (let i = 0; i < count; i++) {
            try {
              const text = (await reviewTexts.nth(i).innerText()).trim();
              if (text) result.top_reviews.push(text.substring(0, 200));
            } catch { continue; }
          }
        } catch { /* ignore */ }

        log.info(`    Rating: ${result.rating}, Reviews: ${result.review_count}`);
      } else {
        log.info('    No Reviews tab found');
      }

      // Overview tab
      try {
        const overviewTab = page.locator('button[aria-label*="Overview"]');
        if (await overviewTab.count() > 0) {
          await overviewTab.first().click();
          await randomDelay(1000, 2000);
        }
      } catch { /* ignore */ }

      // About tab
      try {
        const aboutTab = page.locator('button[aria-label*="About"]');
        if (await aboutTab.count() > 0) {
          await aboutTab.first().click();
          await randomDelay(1000, 2000);
          const descEl = page.locator('div.PYvSYb').first();
          if (await descEl.count() > 0) {
            result.about_text = (await descEl.innerText()).trim().substring(0, 500);
          }
        }
      } catch { /* ignore */ }

      log.info(`  ${domain}: rating=${result.rating}, reviews=${result.review_count}, top_reviews=${result.top_reviews.length}`);
    } catch (err: any) {
      log.error(`Error analyzing GBP for ${domain}: ${err.message}`);
    } finally {
      await page.close();
    }

    return result;
  }

  // ===== Google Places API Method (accurate, no scraping) =====

  private async analyzeGbpViaApi(domain: string): Promise<GbpResult> {
    const result: GbpResult = { ...EMPTY_GBP, top_reviews: [], review_details: [], recent_posts: [] };

    try {
      let matchedPlace: any = null;

      // Path A: Maps URL provided — resolve Place ID and fetch directly (no text search)
      const mapsUrl = this.mapsUrls[domain];
      if (mapsUrl) {
        log.info(`  [API] Using Maps URL for ${domain}: ${mapsUrl}`);
        const placeId = await this.resolvePlaceId(mapsUrl);
        if (placeId) {
          log.info(`  [API] Resolved Place ID: ${placeId}`);
          matchedPlace = await this.fetchPlaceDirectly(placeId);
          if (matchedPlace) {
            log.info(`  [API] Direct fetch succeeded: "${matchedPlace.displayName?.text}"`);
          }
        }
      }

      // Path B: No Maps URL or resolution failed — fall back to text search
      if (!matchedPlace) {
        const businessName = this.businessNames[domain] || domain.split('.')[0];
        const searchQuery = this.location ? `${businessName} ${this.location}` : businessName;
        log.info(`  [API] Text searching: ${searchQuery}`);

        const searchResp = await axios.post(
          'https://places.googleapis.com/v1/places:searchText',
          { textQuery: searchQuery },
          {
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': GOOGLE_PLACES_API_KEY,
              'X-Goog-FieldMask': 'places.id,places.displayName,places.websiteUri,places.rating,places.userRatingCount,places.editorialSummary,places.photos,places.googleMapsUri',
            },
            timeout: 15000,
          },
        );

        const places = searchResp.data.places || [];
        if (!places.length) {
          log.warn(`  [API] No places found for "${searchQuery}"`);
          return result;
        }

        // Find all places matching our domain, pick the one with most reviews
        const domainLower = domain.toLowerCase();
        const domainMatches = places.filter((p: any) => (p.websiteUri || '').toLowerCase().includes(domainLower));

        if (domainMatches.length > 1) {
          domainMatches.sort((a: any, b: any) => (b.userRatingCount || 0) - (a.userRatingCount || 0));
          matchedPlace = domainMatches[0];
          log.info(`  [API] ${domainMatches.length} places share domain. Picked "${matchedPlace.displayName?.text}" (${matchedPlace.userRatingCount} reviews)`);
        } else if (domainMatches.length === 1) {
          matchedPlace = domainMatches[0];
        } else {
          log.warn(`  [API] No exact domain match for ${domain}. Using first result.`);
          matchedPlace = places[0];
        }
      }

      if (!matchedPlace) return result;

      result.has_gbp = true;
      result.rating = matchedPlace.rating || 0;
      result.review_count = matchedPlace.userRatingCount || 0;
      result.about_text = matchedPlace.editorialSummary?.text || '';
      result.display_name = matchedPlace.displayName?.text || '';
      result.google_maps_url = matchedPlace.googleMapsUri || '';

      // Photo analysis
      const photos = matchedPlace.photos || [];
      result.photo_count = photos.length;
      const businessDisplayName = (matchedPlace.displayName?.text || '').toLowerCase();
      let ownerCount = 0;
      let customerCount = 0;
      for (const photo of photos) {
        const authorName = (photo.authorAttributions?.[0]?.displayName || '').toLowerCase();
        if (authorName && authorName === businessDisplayName) ownerCount++;
        else customerCount++;
      }
      result.owner_photos = ownerCount;
      result.customer_photos = customerCount;
      log.info(`  [API] ${domain}: rating=${result.rating}, reviews=${result.review_count}, photos=${result.photo_count} (owner: ${ownerCount}, customer: ${customerCount})`);

      // Fetch reviews — either already in matchedPlace (direct fetch) or separate call
      const reviews = matchedPlace.reviews || [];
      if (reviews.length === 0 && matchedPlace.id) {
        // Text search doesn't return reviews — fetch separately
        try {
          const detailsResp = await axios.get(
            `https://places.googleapis.com/v1/places/${matchedPlace.id}`,
            {
              headers: { 'X-Goog-Api-Key': GOOGLE_PLACES_API_KEY, 'X-Goog-FieldMask': 'reviews' },
              timeout: 15000,
            },
          );
          reviews.push(...(detailsResp.data.reviews || []));
        } catch (err: any) {
          log.warn(`  [API] Could not fetch reviews: ${err.message}`);
        }
      }

      for (const rev of reviews.slice(0, 5)) {
        const text = rev.text?.text || '';
        if (text) {
          result.top_reviews.push(text.substring(0, 200));
          result.review_details.push({
            author: rev.authorAttribution?.displayName || 'Anonymous',
            rating: rev.rating || 0,
            text: text.substring(0, 200),
            relative_time: rev.relativePublishTimeDescription || '',
          });
        }
      }
      log.info(`  [API] Got ${result.review_details.length} reviews`);

    } catch (err: any) {
      log.error(`  [API] Error for ${domain}: ${err.message}`);
    }

    return result;
  }

  async analyzeAllViaApi(): Promise<Record<string, GbpResult>> {
    if (!GOOGLE_PLACES_API_KEY) {
      log.warn('[API] No GOOGLE_PLACES_API_KEY set. Returning empty GBP data.');
      const empty: Record<string, GbpResult> = {};
      for (const d of this.domains) empty[d] = { ...EMPTY_GBP, top_reviews: [], review_details: [], recent_posts: [] };
      return empty;
    }

    const results: Record<string, GbpResult> = {};
    for (const domain of this.domains) {
      log.info(`[API] Analyzing GBP: ${domain}`);
      results[domain] = await this.analyzeGbpViaApi(domain);
    }
    return results;
  }

  // ===== Browser Method (existing, Playwright-based) =====

  async analyzeAll(): Promise<Record<string, GbpResult>> {
    const results: Record<string, GbpResult> = {};
    try {
      const context = await browserService.getContext();

      for (const domain of this.domains) {
        log.info(`Analyzing GBP: ${domain}`);
        results[domain] = await this.analyzeGbp(context, domain);
        await randomDelay(2000, 4000);
      }
    } catch (err: any) {
      log.error(`GBP analysis error: ${err.message}`);
      for (const domain of this.domains) {
        if (!(domain in results)) results[domain] = { ...EMPTY_GBP, top_reviews: [], review_details: [], recent_posts: [] };
      }
    }
    return results;
  }
}
