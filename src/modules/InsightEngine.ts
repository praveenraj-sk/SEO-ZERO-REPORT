import { createModuleLogger } from '../config/logger';
import { ProcessedData, ProcessedCompetitor, Insights, CompetitorInsight, OnPageResult, GbpResult, MetaTagInsights } from '../types';

const log = createModuleLogger('InsightEngine');

export class InsightEngine {
  private competitors: ProcessedCompetitor[];
  private marketBaseline: { avg_authority: number; avg_traffic: number; avg_backlinks: number };
  private clientDomain: string | null;

  constructor(processedData: ProcessedData, clientDomain?: string | null) {
    this.competitors = processedData.competitors;
    this.marketBaseline = processedData.market_baseline;
    this.clientDomain = clientDomain || null;
  }

  private getClientData(): ProcessedCompetitor | null {
    if (!this.clientDomain) return null;
    return this.competitors.find((c) => c.domain === this.clientDomain) || null;
  }

  private generateCompetitorDescription(comp: ProcessedCompetitor): string {
    const name = comp.business_name || comp.domain;
    const score = comp.seo_score;
    const auth = comp.authority_score;
    const onpage = comp.onpage as OnPageResult;
    const hasSchema = onpage?.has_schema ?? false;
    const blogCount = onpage?.blog_count ?? 0;
    const traffic = comp.organic_traffic;

    const parts: string[] = [];

    if (score >= 7) {
      parts.push(`SEO is well implemented for ${name}.`);
    } else if (score >= 4) {
      if (auth >= 30) {
        parts.push(`SEO was done by ${name} (Main), but it is not well optimized.`);
      } else {
        parts.push('Basic SEO has been implemented, but optimization is incomplete.');
      }
    } else if (score >= 2) {
      parts.push(`Franchise-SEO was done by ${name} (Main), but the optimization is poor.`);
    } else {
      parts.push('No SEO has been implemented.');
    }

    if (!hasSchema) parts.push('No schema markup detected.');
    if (blogCount === 0 && traffic < 100) parts.push('No content strategy visible.');

    return parts.join(' ');
  }

  private generateTechnicalSummary(comp: ProcessedCompetitor): string {
    const vitals = comp.web_vitals;
    const mobileScore = (vitals?.mobile as any)?.score?.value ?? 0;
    const desktopScore = (vitals?.desktop as any)?.score?.value ?? 0;

    if (mobileScore >= 90 && desktopScore >= 90) {
      return 'Technically, this website performs excellently. Both mobile and desktop scores are strong.';
    } else if (mobileScore >= 50 && desktopScore >= 50) {
      return 'Technically, this website is acceptable. There are some areas for improvement.';
    } else if (mobileScore > 0 || desktopScore > 0) {
      return 'Technically, this website needs significant improvements in page speed and core web vitals.';
    }
    return 'Core Web Vitals data is unavailable for this website.';
  }

  private generateImageInsight(comp: ProcessedCompetitor): string {
    const onpage = comp.onpage as OnPageResult;
    if (!onpage || !onpage.total_images) return 'No images found on the homepage.';

    const parts = [`Total ${onpage.total_images} images`];
    if (onpage.missing_alt > 0) parts.push(`with ${onpage.missing_alt} missing alt text`);
    if (onpage.large_images > 0) parts.push(`and ${onpage.large_images} over 100 KB`);
    parts.push(`- ${comp.image_risk}`);

    return parts.join(', ') + '.';
  }

  private generateFormatRecommendation(comp: ProcessedCompetitor): string {
    const formats = (comp.onpage as OnPageResult)?.image_formats ?? [];
    if (!formats.length) return '';

    const modern = new Set(['webp', 'avif', 'svg']);
    const hasModern = formats.some((f) => modern.has(f.toLowerCase()));

    if (hasModern) {
      return `Currently using ${formats.join(', ')}. Good use of modern formats.`;
    }
    const formatNames = formats.map(f => f.toUpperCase()).join(', ');
    return `Currently ${formatNames}. Preferred formats: WebP or AVIF for better performance.`;
  }

  private generateOffpageInsight(comp: ProcessedCompetitor): string {
    const blogCount = (comp.onpage as OnPageResult)?.blog_count ?? 0;
    const backlinks = comp.backlinks;

    if (blogCount === 0 && backlinks === 0) {
      return 'The website currently shows no off-page SEO activity. Both blog content creation and strategic backlink building are critical areas that need immediate attention to significantly improve search engine visibility and enhance overall domain authority.';
    } else if (blogCount === 0) {
      return 'No blog content found. Content creation is vital for organic traffic and thought leadership.';
    } else if (backlinks === 0) {
      return 'No quality backlinks detected. Backlinks are crucial for improving domain authority and search engine ranking.';
    }
    return `The website has ${blogCount} blog posts and ${Math.floor(backlinks)} backlinks. Continue building quality content and earning authoritative links.`;
  }

  private generateGbpInsights(comp: ProcessedCompetitor): Record<string, string> {
    const gbp = comp.gbp as GbpResult;
    const insights: Record<string, string> = {};

    if (!gbp?.has_gbp) {
      insights.status = 'No Google Business Profile found. Creating and optimizing a GBP is critical for local SEO.';
      insights.reviews = 'Create a GBP listing and start collecting reviews immediately.';
      insights.photos = 'Upload at least 10 high-quality photos of your business.';
      insights.updates = 'Post updates regularly, at least twice a month.';
      insights.about = 'Add a detailed business description with relevant keywords.';
      insights.products = 'List all your services under Products section.';
      return insights;
    }

    const reviewCount = gbp.review_count || 0;
    const rating = gbp.rating || 0;
    const ownerPhotos = gbp.owner_photos || 0;
    const customerPhotos = gbp.customer_photos || 0;
    const photoCount = gbp.photo_count || 0;

    // Find best competitor's review count for comparison
    const otherGbps = this.competitors
      .filter((c) => c.domain !== comp.domain)
      .map((c) => c.gbp as GbpResult)
      .filter((g) => g?.has_gbp);
    const bestCompetitorReviews = otherGbps.length > 0
      ? Math.max(...otherGbps.map((g) => g.review_count || 0))
      : 0;

    // Reviews insight
    if (reviewCount === 0) {
      insights.reviews = bestCompetitorReviews > 0
        ? `You have 0 reviews while your competitor has ${bestCompetitorReviews}. This is a critical gap. Request reviews from customers after every interaction.`
        : 'You have 0 reviews. Start requesting reviews from satisfied customers immediately — aim for 5+ reviews per month.';
    } else if (reviewCount > 50 && rating >= 4.5) {
      insights.reviews = `Strong review profile — ${reviewCount} reviews at ${rating}★. Keep the momentum, reply to every review.`;
    } else if (reviewCount > 20) {
      insights.reviews = bestCompetitorReviews > reviewCount
        ? `You have ${reviewCount} reviews but your competitor has ${bestCompetitorReviews}. Push for 50+ reviews to close the gap.`
        : `Good — ${reviewCount} reviews at ${rating}★. Aim for 50+ to dominate local search.`;
    } else {
      insights.reviews = `Only ${reviewCount} reviews. Ask customers for reviews after service — aim for at least 25 reviews.`;
    }

    // Review recency insight
    if (gbp.review_details && gbp.review_details.length > 0) {
      const latest = gbp.review_details[0];
      if (latest.relative_time.includes('month') || latest.relative_time.includes('year')) {
        insights.review_recency = `Your latest review is from ${latest.relative_time}. Google favors businesses with fresh reviews — aim for new reviews every week.`;
      }
    } else if (reviewCount === 0) {
      insights.review_recency = 'No reviews at all. Google ranks businesses with active review flow higher in local results.';
    }

    // Photos insight
    if (photoCount === 0) {
      insights.photos = 'No photos on your GBP. Upload at least 10 photos — business exterior, interior, team, and services.';
    } else if (customerPhotos === 0) {
      insights.photos = `All ${photoCount} photos are uploaded by you. Encourage customers to share their photos — customer photos boost credibility and trust.`;
    } else {
      insights.photos = `${ownerPhotos} owner photos, ${customerPhotos} customer photos. Post new photos at least twice a month to show activity.`;
    }

    // About section
    if (!gbp.about_text) {
      insights.about = 'Your GBP has no business description. Add a keyword-rich description highlighting your services and location.';
    } else {
      insights.about = 'Good — you have a business description. Keep it updated with relevant keywords and service highlights.';
    }

    // Updates/Posts
    insights.updates = 'Post updates on GBP at least 2x/month — announcements, events, offers. Google rewards active profiles.';

    // Products/Services
    insights.products = 'List all your services under the Products section in GBP — this helps Google match you to relevant searches.';

    return insights;
  }

  private generateMetaInsights(comp: ProcessedCompetitor): MetaTagInsights | undefined {
    const onpage = comp.onpage as OnPageResult;
    const pageMeta = onpage?.page_meta;
    if (!pageMeta || pageMeta.length === 0) return undefined;

    const seoPlugin: string = comp.seo_plugin || '';

    const MAX_SHOW = 3;

    // Missing titles
    const missingTitles = pageMeta.filter(p => !p.title || p.title_length === 0).map(p => p.url);

    // Short titles (< 50 chars, but not missing)
    const shortTitlesAll = pageMeta.filter(p => p.title_length > 0 && p.title_length < 50);
    const shortTitles = shortTitlesAll.slice(0, MAX_SHOW).map(p => ({ url: p.url, title: p.title, length: p.title_length }));
    const moreShortTitles = Math.max(0, shortTitlesAll.length - MAX_SHOW);

    // Duplicate titles
    const titleMap: Record<string, string[]> = {};
    for (const p of pageMeta) {
      if (!p.title) continue;
      if (!titleMap[p.title]) titleMap[p.title] = [];
      titleMap[p.title].push(p.url);
    }
    const duplicateTitles = Object.entries(titleMap)
      .filter(([, urls]) => urls.length > 1)
      .map(([title, urls]) => ({ title, urls }));

    // Missing descriptions
    const missingDesc = pageMeta.filter(p => !p.desc || p.desc_length === 0).map(p => p.url);

    // Short descriptions (< 120 chars, but not missing)
    const shortDescAll = pageMeta.filter(p => p.desc_length > 0 && p.desc_length < 120);
    const shortDesc = shortDescAll.slice(0, MAX_SHOW).map(p => ({ url: p.url, length: p.desc_length }));
    const moreShortDesc = Math.max(0, shortDescAll.length - MAX_SHOW);

    // Long descriptions (> 300 chars)
    const longDescAll = pageMeta.filter(p => p.desc_length > 300);
    const longDesc = longDescAll.slice(0, MAX_SHOW).map(p => ({ url: p.url, length: p.desc_length }));

    return {
      seo_plugin: seoPlugin,
      missing_titles: missingTitles,
      short_titles: shortTitles,
      duplicate_titles: duplicateTitles,
      missing_desc: missingDesc,
      short_desc: shortDesc,
      long_desc: longDesc,
      more_short_titles: moreShortTitles,
      more_short_desc: moreShortDesc,
    };
  }

  private getAuthorityInsight(clientAuth: number, avgAuth: number): string {
    const gap = avgAuth - clientAuth;
    if (gap > 20) {
      return 'CRITICAL GAP: Your competitors have overwhelming domain authority. An aggressive link-building strategy is required immediately to compete on page 1.';
    } else if (gap > 5) {
      return 'MODERATE GAP: You are slightly behind in authority. Focus on acquiring a few high-quality, local links to level the playing field.';
    }
    return 'STRENGTH: You have a higher or equal authority score than the market average. Focus entirely on content optimization rather than link acquisition.';
  }

  private getTrafficInsight(avgTraffic: number): string {
    if (avgTraffic > 5000) {
      return `HIGH INTENT MARKET: Competitors are capturing an estimated ${Math.floor(avgTraffic)} organic clicks per month. The local search volume is exceptional.`;
    } else if (avgTraffic > 500) {
      return `STEADY MARKET: The market captures around ${Math.floor(avgTraffic)} organic clicks monthly. There is consistent local demand.`;
    }
    return 'LOW VOLUME MARKET: Organic traffic is generally low across competitors. Focus on highly specific long-tail keywords or supplement with local ads.';
  }

  private generateActions(authGap: number): string[] {
    const actions: string[] = [];
    if (authGap > 10) {
      actions.push('Launch a localized Digital PR campaign to acquire 5-10 authoritative local backlinks.');
    } else {
      actions.push('Audit existing content for missing local intent keywords (e.g., "near me", specific neighborhoods).');
    }
    actions.push('Ensure your Google Business Profile is fully optimized with weekly posts and fresh image uploads.');
    return actions;
  }

  generate(): Insights {
    log.info('Generating insights...');

    if (!this.competitors.length) {
      return {
        authority_analysis: '',
        traffic_analysis: '',
        action_plan: [],
        competitor_insights: {},
      };
    }

    const avgAuth = this.marketBaseline.avg_authority;
    const avgTraffic = this.marketBaseline.avg_traffic;
    const client = this.getClientData();
    const clientAuth = client?.authority_score ?? 0;

    const competitorInsights: Record<string, CompetitorInsight> = {};
    for (const comp of this.competitors) {
      competitorInsights[comp.domain] = {
        description: this.generateCompetitorDescription(comp),
        technical_summary: this.generateTechnicalSummary(comp),
        image_insight: this.generateImageInsight(comp),
        format_recommendation: this.generateFormatRecommendation(comp),
        offpage_insight: this.generateOffpageInsight(comp),
        gbp_insights: this.generateGbpInsights(comp),
        meta_insights: this.generateMetaInsights(comp),
      };
    }

    const authGap = avgAuth - clientAuth;

    const insights: Insights = {
      authority_analysis: this.getAuthorityInsight(clientAuth, avgAuth),
      traffic_analysis: this.getTrafficInsight(avgTraffic),
      action_plan: this.generateActions(authGap),
      competitor_insights: competitorInsights,
    };

    log.info('Insights generated successfully');
    return insights;
  }
}
