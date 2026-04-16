// ===== Input Types =====

export interface BusinessData {
  business_name: string;
  service: string;
  location: string;
  website?: string | null;
  competitors: string[];
  use_dummy?: boolean;
  logo?: string | null;
}

// ===== Raw Extraction Types =====

export interface SeoMetrics {
  domain: string;
  authority_score: number | string;
  organic_traffic: number | string;
  organic_keywords: number | string;
  backlinks: number | string;
  top_keywords: KeywordEntry[];
  top_10_keywords_count: number;
}

export interface KeywordEntry {
  keyword: string;
  volume: string | number;
  position: number;
  relevance_score?: number;
  intent?: 'Commercial' | 'Transactional' | 'Navigational' | 'Informational';
  opportunity?: 'Very High' | 'High' | 'Medium' | 'Low';
}

export interface KeywordExtractionResult {
  keywords: KeywordEntry[];
  top10_count: number;
}

export interface DeviceVitals {
  score: number;
  fcp: string;
  lcp: string;
  cls: string;
  tbt: string;
  speed_index: string;
}

export interface WebVitalsResult {
  mobile: DeviceVitals;
  desktop: DeviceVitals;
}

export interface PageMetaItem {
  url: string;
  title: string;
  title_length: number;
  desc: string;
  desc_length: number;
}

export interface OnPageResult {
  total_images: number;
  missing_alt: number;
  large_images: number;
  max_image_size_kb: number;
  image_formats: string[];
  has_schema: boolean;
  schema_types: string[];
  blog_count: number;
  pages_crawled: number;
  crawl_mode: 'full_site' | 'specific';
  noindex_pages: string[];
  has_custom_404: boolean;
  total_pages: number;
  wrong_section_pages: string[];
  page_meta: PageMetaItem[];
  h1_missing_pages: string[];
  h1_multiple_pages: Array<{ url: string; count: number }>;
  canonical_missing_pages: string[];
  canonical_mismatch_pages: Array<{ url: string; canonical: string }>;
  has_sitemap: boolean;
  sitemap_url: string;
  has_robots_txt: boolean;
  robots_disallow_all: boolean;
  // New technical issue fields
  unminified_js_css_count: number;
  low_text_html_pages: string[];
  underscore_url_pages: string[];
  health_score: number;
}

export interface GbpReviewDetail {
  author: string;
  rating: number;
  text: string;
  relative_time: string;  // "3 weeks ago", "9 months ago"
}

export interface GbpResult {
  has_gbp: boolean;
  rating: number;
  review_count: number;
  top_reviews: string[];
  review_details: GbpReviewDetail[];
  about_text: string;
  recent_posts: string[];
  photo_count: number;
  owner_photos: number;       // photos uploaded by business
  customer_photos: number;    // photos uploaded by customers
  display_name: string;       // how business appears on Google
  google_maps_url: string;    // direct link to listing
}

export interface SiteInfoResult {
  business_name: string;
  seo_plugin: string;
  location_target: {
    count: number;
    description: string;
    matched_areas?: string[];
    matched_urls?: string[];
    is_templated?: boolean;
    template_similarity?: number;
  };
}

// ===== Raw Merged Entry (before processing) =====

export interface RawCompetitorEntry extends SeoMetrics {
  indexed_pages: number;
  web_vitals: WebVitalsResult | Record<string, never>;
  onpage: OnPageResult | Record<string, never>;
  platform: string;
  business_name: string;
  location_target: { count?: number; description: string };
  gbp: GbpResult | Record<string, never>;
  seo_plugin: string;
}

// ===== Processed Types =====

export interface ClassifiedVital {
  value: number;
  rating: string;
  color: string;
}

export interface ClassifiedScore {
  value: number;
  color: string;
}

export interface ProcessedDeviceVitals {
  score: ClassifiedScore;
  fcp: ClassifiedVital;
  lcp: ClassifiedVital;
  cls: ClassifiedVital;
  tbt: ClassifiedVital;
  speed_index: ClassifiedVital;
}

export interface ProcessedWebVitals {
  mobile: ProcessedDeviceVitals | Record<string, never>;
  desktop: ProcessedDeviceVitals | Record<string, never>;
}

export interface ProcessedCompetitor {
  domain: string;
  business_name: string;
  authority_score: number;
  organic_traffic: number;
  organic_traffic_display: string;
  organic_keywords: number;
  backlinks: number;
  indexed_pages: number;
  top_10_keywords_count: number;
  top_keywords: KeywordEntry[];
  web_vitals: ProcessedWebVitals;
  onpage: OnPageResult | Record<string, never>;
  image_risk: string;
  platform: string;
  location_target: { count?: number; description: string };
  gbp: GbpResult | Record<string, never>;
  seo_score: number;
  seo_status: string;
  seo_plugin: string;
  health_score: number;
}

export interface MarketBaseline {
  avg_authority: number;
  avg_traffic: number;
  avg_backlinks: number;
}

export interface ProcessedData {
  competitors: ProcessedCompetitor[];
  market_baseline: MarketBaseline;
}

// ===== Insight Types =====

export interface MetaTagInsights {
  seo_plugin: string;
  missing_titles: string[];
  short_titles: Array<{ url: string; title: string; length: number }>;
  duplicate_titles: Array<{ title: string; urls: string[] }>;
  missing_desc: string[];
  short_desc: Array<{ url: string; length: number }>;
  long_desc: Array<{ url: string; length: number }>;
  more_short_titles: number;
  more_short_desc: number;
}

export interface CompetitorInsight {
  description: string;
  technical_summary: string;
  image_insight: string;
  format_recommendation: string;
  offpage_insight: string;
  gbp_insights: Record<string, string>;
  meta_insights?: MetaTagInsights;
}

export interface Insights {
  authority_analysis: string;
  traffic_analysis: string;
  action_plan: string[];
  competitor_insights: Record<string, CompetitorInsight>;
}

// ===== SSE / Pipeline Types =====

export type StepStatus = 'pending' | 'running' | 'done' | 'error';

export interface PipelineStep {
  id: string;
  label: string;
  status: StepStatus;
  detail?: string;
  error?: string;
}

export interface SseStepEvent {
  type: 'step_update';
  data: PipelineStep;
}

export interface SsePipelineComplete {
  type: 'pipeline_complete';
  data: { report_id: string };
}

export interface SsePipelineError {
  type: 'pipeline_error';
  data: { error: string };
}

export interface SseExtractionComplete {
  type: 'extraction_complete';
  data: { domain_count: number };
}

export type SseEvent = SseStepEvent | SsePipelineComplete | SsePipelineError | SseExtractionComplete;
