import { BusinessData, ProcessedData, ProcessedCompetitor, Insights, CompetitorInsight } from '../types';

export function getDummyProcessedData(businessData: BusinessData): ProcessedData {
  const competitorsList = [...businessData.competitors];
  if (businessData.website && !competitorsList.includes(businessData.website)) {
    competitorsList.unshift(businessData.website);
  }

  const results: ProcessedCompetitor[] = competitorsList.map((domain) => {
    const mPerf = Math.floor(Math.random() * 65) + 30;
    const dPerf = Math.floor(Math.random() * 48) + 50;
    const blogCount = Math.floor(Math.random() * 30);

    return {
      domain,
      business_name: domain.split('.')[0].charAt(0).toUpperCase() + domain.split('.')[0].slice(1),
      authority_score: Math.floor(Math.random() * 50) + 10,
      organic_traffic: Math.floor(Math.random() * 49500) + 500,
      organic_traffic_display: `${Math.floor(Math.random() * 49) + 1}k`,
      organic_keywords: Math.floor(Math.random() * 200) + 10,
      backlinks: Math.floor(Math.random() * 4900) + 100,
      indexed_pages: Math.floor(Math.random() * 950) + 50,
      top_10_keywords_count: Math.floor(Math.random() * 95) + 5,
      top_keywords: [
        { keyword: 'best school', position: 1, volume: 1200 },
        { keyword: 'top education', position: 3, volume: 800 },
        { keyword: 'igcse chennai', position: 5, volume: 500 },
      ],
      web_vitals: {
        mobile: {
          score: { value: mPerf, color: mPerf >= 90 ? '#0cce6b' : mPerf >= 50 ? '#ffa400' : '#ff4e42' },
          fcp: { value: 1.2, rating: 'Good', color: '#0cce6b' },
          lcp: { value: 2.8, rating: 'Medium', color: '#ffa400' },
          cls: { value: 0.05, rating: 'Good', color: '#0cce6b' },
          tbt: { value: 150, rating: 'Good', color: '#0cce6b' },
          speed_index: { value: 2.1, rating: 'Good', color: '#0cce6b' },
        },
        desktop: {
          score: { value: dPerf, color: dPerf >= 90 ? '#0cce6b' : dPerf >= 50 ? '#ffa400' : '#ff4e42' },
          fcp: { value: 0.8, rating: 'Good', color: '#0cce6b' },
          lcp: { value: 1.5, rating: 'Good', color: '#0cce6b' },
          cls: { value: 0.02, rating: 'Good', color: '#0cce6b' },
          tbt: { value: 50, rating: 'Good', color: '#0cce6b' },
          speed_index: { value: 1.1, rating: 'Good', color: '#0cce6b' },
        },
      },
      onpage: {
        total_images: 45,
        missing_alt: 12,
        large_images: 5,
        max_image_size_kb: 850,
        image_formats: ['JPG', 'PNG', 'WebP'],
        has_schema: true,
        schema_types: ['Organization', 'LocalBusiness', 'FAQPage'],
        blog_count: blogCount,
        pages_crawled: 0,
        crawl_mode: 'full_site',
        noindex_pages: [],
        has_custom_404: true,
        total_pages: 45,
        wrong_section_pages: [],
        page_meta: [
          { url: 'https://example.com/', title: 'Example – Interior Design Chennai', title_length: 34, desc: 'We design beautiful interiors', desc_length: 29 },
          { url: 'https://example.com/contact/', title: 'Contact', title_length: 7, desc: '', desc_length: 0 },
        ],
        h1_missing_pages: [],
        h1_multiple_pages: [],
        canonical_missing_pages: [],
        canonical_mismatch_pages: [],
        has_sitemap: true,
        sitemap_url: `https://${domain}/sitemap.xml`,
        has_robots_txt: true,
        robots_disallow_all: false,
        unminified_js_css_count: 0,
        low_text_html_pages: [],
        underscore_url_pages: [],
        health_score: 0,
      },
      image_risk: 'Medium Risk',
      platform: 'WordPress',
      location_target: { count: 2, description: 'Targeting Chennai and surrounding suburbs.' },
      gbp: {
        has_gbp: true,
        rating: 4.5,
        review_count: 85,
        about_text: 'We provide world-class education with a focus on holistic development.',
        recent_posts: ['Enrolling now for 2026!', 'Our students won the regional science fair.'],
        top_reviews: [
          'Excellent faculty and great environment.',
          'The best school in the area for IGCSE.',
        ],
        review_details: [
          { author: 'John D', rating: 5, text: 'Excellent faculty and great environment.', relative_time: '2 weeks ago' },
          { author: 'Sarah M', rating: 4, text: 'The best school in the area for IGCSE.', relative_time: '1 month ago' },
        ],
        photo_count: 10,
        owner_photos: 8,
        customer_photos: 2,
        display_name: domain.split('.')[0].charAt(0).toUpperCase() + domain.split('.')[0].slice(1),
        google_maps_url: '',
      },
      seo_score: Math.floor(Math.random() * 6) + 3,
      seo_status: 'Average',
      seo_plugin: '',
      health_score: Math.floor(Math.random() * 30) + 60,
    };
  });

  return {
    competitors: results,
    market_baseline: {
      avg_authority: 35.0,
      avg_traffic: 15000.0,
      avg_backlinks: 1200.0,
    },
  };
}

export function getDummyInsights(processedData: ProcessedData, businessData: BusinessData): Insights {
  const competitorInsights: Record<string, CompetitorInsight> = {};

  for (const comp of processedData.competitors) {
    const onpage = comp.onpage as any;
    const gbp = comp.gbp as any;
    competitorInsights[comp.domain] = {
      description: `SEO is moderately implemented for ${comp.business_name}. They have a strong local presence but need better mobile optimization.`,
      technical_summary: 'Technically, this website performs okay. There are some render-blocking resources that should be deferred.',
      image_insight: `Total ${onpage.total_images} images, with ${onpage.missing_alt} missing alt text and ${onpage.large_images} over 100 KB - Medium Risk`,
      format_recommendation: 'Currently using JPG, PNG. Preferred formats: WebP or AVIF for better performance.',
      offpage_insight: `The website has ${onpage.blog_count} blog posts and ${comp.backlinks} backlinks. High dependency on organic growth.`,
      gbp_insights: {
        reviews: `Good start with ${gbp.review_count} reviews. Aim for 100+ reviews to dominate local search.`,
      },
      meta_insights: undefined,
    };
  }

  return {
    authority_analysis: 'MODERATE GAP: You are slightly behind in authority. Focus on acquiring a few high-quality, local links.',
    traffic_analysis: 'HIGH INTENT MARKET: Competitors are capturing significant organic clicks. There is high demand for your services.',
    action_plan: [
      'Launch a localized Digital PR campaign.',
      'Optimize images for better LCP scores.',
      'Ensure Google Business Profile has weekly updates.',
    ],
    competitor_insights: competitorInsights,
  };
}
