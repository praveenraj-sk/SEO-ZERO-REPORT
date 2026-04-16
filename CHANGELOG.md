# SEO Zero — Changelog

## Branch: `pandi` — Major Upgrade Session

---

## What The Project Was Before (Original State)

### Data Collection
- Used **seoshope.com (Semrush behind login)** via Playwright browser automation to extract keyword rankings
- Required **manual Cloudflare captcha solving** every time the session started
- Session expired every **14 minutes** (`SEMRUSH_TIMEOUT_MINUTES=14`)
- Resulted in **"No keywords found"** for ~80% of reports because the scraper got bot-blocked
- One API call per domain (not efficient)

### Technical Issues Detection
- Only detected: sitemap, robots.txt, custom 404, noindex pages, H1 missing/multiple, canonical issues, image alt text
- No Unminified JS/CSS detection
- No Text-to-HTML ratio check
- No Underscore-in-URL detection
- No Health Score (0–100) calculation

### Keyword Data
- No search intent classification (Commercial / Transactional / Navigational / Informational)
- No opportunity scoring (Very High / High / Medium / Low)

### Report Template
- Competitor descriptions in the comparison table were **hardcoded placeholder text**: "Add description line 1 here"
- PDF had no `@page` rule — incorrect page sizing in Playwright PDF export
- No `page-break-inside: avoid` — cards and tables would split mid-page
- No Health Score shown anywhere on the report
- Keyword table had no Intent or Opportunity columns
- No "Critical Technical Issues" section

### Editor
- Basic contenteditable editing in iframe
- No visual indication of what's editable
- No page number badges
- Sidebar did not highlight current page while scrolling

---

## All Changes Made

### 1. Replaced SeoExtractor with SerpApiSeoExtractor

**Deleted:** `src/modules/SeoExtractor.ts`  
**Created:** `src/modules/SerpApiSeoExtractor.ts`

| Before | After |
|--------|-------|
| Playwright scraping seoshope.com | Clean REST API calls |
| Manual captcha every session | Zero manual steps |
| 14-minute session timeout | No timeout |
| "No keywords found" 80% of time | Reliable results every time |
| One API call per domain | 15 calls covers ALL domains simultaneously |
| No keyword intent/opportunity | Every keyword has intent + opportunity |

**How it works now:**
- Generates 15 keywords from `service + location` (e.g. "dental clinic in Chennai")
- One Serper.dev API call per keyword
- Each SERP result scanned for ALL domains at once → very efficient
- CTR-by-position formula estimates organic traffic

**Keyword enrichment added:**
- `classifyIntent(keyword)` → Commercial / Transactional / Navigational / Informational
- `classifyOpportunity(position)` → Very High (pos 11–20) / High (4–10) / Medium (21–30) / Low (1–3 or 31+)

---

### 2. Switched from SerpAPI to Serper.dev (Free)

**File:** `src/config/settings.ts`, `src/modules/SerpApiSeoExtractor.ts`

| | SerpAPI (before) | Serper.dev (after) |
|--|--|--|
| Free searches/month | 100 | **2,500** |
| Cost beyond free | $50/month | Much cheaper |
| Response format | `organic_results[]` | `organic[]` |

- `SERPER_API_KEY` added to `.env` and settings
- Old `SERPAPI_KEY`, `SEOSHOP_USERNAME`, `SEOSHOP_PASSWORD`, `SEMRUSH_TIMEOUT_MINUTES` removed from `.env`
- SerpAPI kept as fallback if `SERPER_API_KEY` not set

---

### 3. New Technical Issue Detections

**Files:** `src/modules/onpage/TechnicalChecks.ts`, `src/modules/onpage/PageCrawler.ts`, `src/modules/OnPageAnalyzer.ts`

Three new checks added:

#### Unminified JS/CSS Detection
```
countUnminifiedAssets(page) → number
```
- Fetches all JS and CSS files loaded on the homepage
- Checks if >5% of lines are longer than 500 characters
- Returns count of unminified files found

#### Low Text-to-HTML Ratio
```
getTextHtmlRatio(page) → number (%)
```
- Ratio of visible text length vs total HTML length
- Pages with ratio < 10% = thin content
- Checked on first 10 pages of crawl

#### Underscore in URL Detection
```
hasUnderscoreInPath(url) → boolean
```
- Checks URL path segments for `_` character
- Google treats underscores as word joiners, not separators
- Hyphens (-) are the SEO-correct separator

---

### 4. Health Score (0–100)

**File:** `src/modules/DataProcessor.ts`

Calculated per competitor. Starts at 100 and deducts:

| Issue | Deduction |
|-------|-----------|
| Missing sitemap | −15 |
| Robots.txt blocking all crawlers | −15 |
| Missing H1 headings (proportional) | up to −15 |
| Missing alt text on images (proportional) | up to −10 |
| No schema markup | −10 |
| Noindex pages | up to −8 |
| Unminified JS/CSS files | up to −10 |
| Low text-to-HTML ratio pages | up to −8 |
| Underscore URLs | up to −5 |
| No custom 404 page | −3 |
| Missing canonical tags | up to −5 |

Minimum score: 0. Shown on cover page with colour coding (green ≥80, orange ≥50, red <50).

---

### 5. Types Updated

**File:** `src/types/index.ts`

Added to `KeywordEntry`:
```typescript
intent?:      'Commercial' | 'Transactional' | 'Navigational' | 'Informational';
opportunity?: 'Very High' | 'High' | 'Medium' | 'Low';
```

Added to `OnPageResult`:
```typescript
unminified_js_css_count: number;
low_text_html_pages:     string[];
underscore_url_pages:    string[];
health_score:            number;
```

Added to `ProcessedCompetitor`:
```typescript
health_score: number;
```

---

### 6. Database (OnPageDAO) Updated

**File:** `src/db/OnPageDAO.ts`

New fields mapped from DB rows:
- `unminified_js_css_count`
- `low_text_html_pages`
- `underscore_url_pages`
- `health_score`

---

### 7. Report Template Improvements

**File:** `views/report_template.hbs`

#### PDF Alignment Fixes
```css
@page { size: A4; margin: 0; }

.card, .comp-card, .warning-box, tr {
  page-break-inside: avoid;
  break-inside: avoid;
}

h2, h3, h4 {
  page-break-after: avoid;
  break-after: avoid;
}
```

#### New Content Added

**Cover page:** Health Score metric tile (4th box alongside Authority, Traffic, Keywords)

**Technical SEO page:** "Critical Technical Issues Requiring Immediate Attention" section
- Red cards: Missing Sitemap, Robots Blocking All, Unminified JS/CSS, Missing H1s
- Orange cards: Low Text-to-HTML Ratio, Underscore URLs
- Additional Warnings list: custom 404, noindex, canonical, multiple H1, no schema

**Keyword table (Off Page SEO):** Intent + Opportunity columns with colour-coded badges

**Competitor comparison table:** Replaced hardcoded "Add description line 1 here" with actual AI-generated descriptions from `InsightEngine`:
- `{{ci.description}}` — SEO quality summary
- `{{ci.offpage_insight}}` — Blog + backlink analysis

---

### 8. Editor UX Improvements

**Files:** `public/js/editor.js`, `public/editor.html`

| Before | After |
|--------|-------|
| No visual indication of editable elements | Blue outline on hover over editable text |
| No page numbers visible | "Page X / N" badge on every page |
| Sidebar showed section name only | Sidebar shows page number + name |
| Sidebar did not scroll-sync | Sidebar auto-highlights current page on scroll |
| No onboarding hint | "✏️ Click any text to edit" toast on first load (4 sec) |
| Generic status bar text | Shows keyboard shortcuts: Ctrl+Z, Del |
| Sidebar header: "Report Sections" | Shows live count: "Pages (8)" |

---

## Pipeline Updates

**Files:** `src/pipeline/ExtractionPipeline.ts`, `src/pipeline/PipelineOrchestrator.ts`

- `SeoExtractor` → `SerpApiSeoExtractor` in both pipeline files
- `extractor.extract(domains)` → `extractor.extractAll(domains)`
- Step label: `'Extracting SEO Rankings (SerpAPI)'`

---

## Free Stack Summary

| Component | Service | Cost |
|-----------|---------|------|
| Keyword rankings | Serper.dev | **Free** (2,500/month) |
| Web Vitals | Google PageSpeed API | **Free** (25,000/day) |
| GBP data | Google Places API | **Free** ($200 credit/month) |
| On-page crawl | Playwright (local) | **Free** |
| Database | PostgreSQL (local / Neon.tech) | **Free** |
| Hosting | Local / Oracle Cloud Free | **Free** |
