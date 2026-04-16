#!/bin/bash
psql -U praveen -d seo_analytics -c "
  TRUNCATE TABLE
    gbp_reviews,
    gbp_profiles,
    onpage_pages,
    onpage_analysis,
    web_vitals,
    keywords,
    seo_metrics,
    site_info,
    domains
  RESTART IDENTITY CASCADE;
"
echo "All tables truncated."
