import { Page, BrowserContext } from 'playwright';
import { createModuleLogger } from '../config/logger';
import { SEOSHOP_USERNAME, SEOSHOP_PASSWORD, SEMRUSH_TIMEOUT_MINUTES } from '../config/settings';
import { browserService } from '../services/BrowserService';
import { SeoMetrics, KeywordEntry, KeywordExtractionResult } from '../types';

const log = createModuleLogger('SeoExtractor');

export class SeoExtractor {
  private loginTime: number = 0;
  private location: string;
  private service: string;

  constructor(location: string = '', service: string = '') {
    this.location = location.toLowerCase().trim();
    this.service = service.toLowerCase().trim();
    if (!SEOSHOP_USERNAME || !SEOSHOP_PASSWORD) {
      log.warn('seoshope.com credentials are not set in .env');
    }
  }

  private isSessionExpired(page: Page): boolean {
    if (Date.now() - this.loginTime > SEMRUSH_TIMEOUT_MINUTES * 60 * 1000) return true;
    return false;
  }

  private async login(page: Page): Promise<void> {
    log.info('Checking seoshope.com session status...');
    await page.goto('https://app.seoshope.com/member', { timeout: 60000 });
    await page.waitForLoadState('networkidle');

    // Check if already logged in
    const isLoggedIn = await page.locator("a.resource-access-btn[href='/page/sem']").isVisible().catch(() => false);
    if (isLoggedIn || page.url().includes('member')) {
      log.info('Already logged in to seoshope!');
      this.loginTime = Date.now();
      return;
    }

    log.info('Not logged in. Proceeding to login page...');
    await page.goto('https://app.seoshope.com/login', { timeout: 60000 });

    await page.fill('#amember-login', SEOSHOP_USERNAME);
    await page.fill('#amember-pass', SEOSHOP_PASSWORD);

    log.warn('ACTION REQUIRED: Please solve the Cloudflare Captcha in the browser window.');
    log.warn('Waiting up to 60 seconds...');

    try {
      await page.waitForURL('**/member**', { timeout: 60000 });
      await page.waitForLoadState('networkidle');
      this.loginTime = Date.now();
      log.info('Login successful.');
    } catch {
      log.error('Timeout waiting for manual Captcha solve.');
    }
  }

  private async navigateToSemrush(page: Page, context: BrowserContext): Promise<Page> {
    log.info('Navigating to Semrush tool dashboard...');
    await page.click("a.resource-access-btn[href='/page/sem']");
    await page.waitForLoadState('networkidle');

    const accessButtons = [
      'SEMrush Server Access 1',
      'SEMrush Server Access 2',
      'SEMrush Server Access 3',
      'SEMrush Server Access 4',
    ];

    for (let attempt = 1; attempt <= 3; attempt++) {
      for (const accessName of accessButtons) {
        try {
          const btn = page.locator('button.semmy-btn', { hasText: accessName });
          if (await btn.count() === 0) continue;

          log.info(`Attempt ${attempt}/3: Clicking '${accessName}'...`);
          const newPagePromise = context.waitForEvent('page', { timeout: 15000 });
          await btn.click();
          const semrushPage = await newPagePromise;
          await semrushPage.waitForLoadState('domcontentloaded');
          await page.waitForTimeout(3000);

          // Check for internal error on the opened page
          const pageContent = await semrushPage.content();
          const hasError = pageContent.toLowerCase().includes('internal server error')
            || pageContent.toLowerCase().includes('502 bad gateway')
            || pageContent.toLowerCase().includes('503 service')
            || pageContent.toLowerCase().includes('something went wrong');

          if (hasError) {
            log.warn(`${accessName} returned an error page. Closing and trying next...`);
            await semrushPage.close();
            continue;
          }

          log.info(`Connected via '${accessName}' successfully.`);
          return semrushPage;
        } catch (err: any) {
          log.warn(`${accessName} failed: ${err.message}. Trying next...`);
        }
      }

      // All access buttons failed this attempt — go back to dashboard and retry
      if (attempt < 3) {
        log.warn(`All access buttons failed on attempt ${attempt}/3. Retrying...`);
        await page.goto('https://app.seoshope.com/page/sem', { timeout: 30000 }).catch(() => {});
        await page.waitForLoadState('networkidle').catch(() => {});
        await page.waitForTimeout(2000);
      }
    }

    throw new Error('All SEMrush access buttons failed after 3 retry rounds');
  }

  private async navigateToDomainOverview(page: Page, domain: string, isFirst: boolean): Promise<void> {
    if (isFirst) {
      // First domain: use landing page input + India selector
      const landingSelector = '*[data-path="landing.input"] input[data-ui-name="Input.Value"]';
      await page.waitForSelector(landingSelector, { timeout: 10000 });
      await page.locator(landingSelector).fill('');
      await page.fill(landingSelector, domain);
      await page.waitForTimeout(500);

      try {
        await page.locator("button[data-ui-name='Select.Trigger']").click({ timeout: 3000, force: true });
        await page.waitForTimeout(1000);
        await page.locator("text='India'").last().click({ timeout: 3000, force: true });
        await page.waitForTimeout(500);
      } catch {
        log.warn('Could not select India. Moving on...');
      }

      try {
        await page.locator("button[data-ui-name='Button']", { hasText: 'Search' }).click({ timeout: 3000, force: true });
      } catch {
        await page.locator(landingSelector).press('Enter');
      }
    } else {
      // Subsequent domains: navigate directly via URL (most reliable)
      const baseUrl = page.url().split('/analytics/')[0];
      const overviewUrl = `${baseUrl}/analytics/overview/?q=${encodeURIComponent(domain)}&searchType=domain&db=in`;
      log.info(`Navigating to Domain Overview via URL for: ${domain}`);
      await page.goto(overviewUrl, { timeout: 30000 });
    }
  }

  // Navigate to the backlinks detail page and count rows where Page AS > 30.
  // Stops at the first row with AS <= 30. Returns the count.
  private async extractBacklinksCount(page: Page, domain: string): Promise<number> {
    try {
      const baseUrl = page.url().split('/analytics/')[0];
      const backlinksUrl = `${baseUrl}/analytics/backlinks/backlinks/?q=${encodeURIComponent(domain)}&searchType=domain`;
      log.info(`Navigating to backlinks detail page for ${domain}`);
      await page.goto(backlinksUrl, { timeout: 30000 });
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(4000);

      // Wait for data rows to appear
      await page.waitForSelector('div[role="row"][data-test-tbody-tr]', { timeout: 10000 }).catch(() => null);
      await page.waitForTimeout(1000);

      const rows = page.locator('div[role="row"][data-test-tbody-tr]');
      const rowCount = await rows.count();
      log.info(`Backlinks table: ${rowCount} rows for ${domain}`);

      let count = 0;
      for (let i = 0; i < rowCount; i++) {
        try {
          const row = rows.nth(i);
          const ascoreEl = row.locator('div[data-test-page-ascore]');
          if (await ascoreEl.count() === 0) continue;
          const ascore = parseInt((await ascoreEl.first().innerText({ timeout: 3000 })).trim()) || 0;
          if (ascore > 30) {
            count++;
          } else {
            log.info(`${domain}: Row ${i + 1} has Page AS=${ascore} (≤30) — stopping. Qualified backlinks = ${count}`);
            break;
          }
        } catch { continue; }
      }

      log.info(`${domain}: Backlinks (Page AS > 30) = ${count}`);
      return count;
    } catch (err: any) {
      log.warn(`Could not extract backlinks count for ${domain}: ${err.message}`);
      return 0;
    }
  }

  private async extractMetricsForDomain(page: Page, domain: string, isFirst: boolean): Promise<SeoMetrics> {
    log.info(`Extracting metrics for: ${domain}`);

    await this.navigateToDomainOverview(page, domain, isFirst);

    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(4000);

    let authScore = '0', traffic = '0', organicKeywords = '0';
    try {
      await page.waitForSelector('a[data-path="overview.summary.click_as"] span[data-ui-name="Link.Text"]', { timeout: 10000 });
      authScore       = (await page.locator('a[data-path="overview.summary.click_as"] span[data-ui-name="Link.Text"]').innerText()).trim();
      traffic         = (await page.locator('a[data-path="overview.summary.click_organic_search_traffic"] span[data-ui-name="Link.Text"]').innerText()).trim();
      organicKeywords = (await page.locator('a[data-path="overview.summary.click_organic_search_keywords"] span[data-ui-name="Link.Text"]').innerText()).trim();
      log.info(`Scraped ${domain}: AS=${authScore}, Traffic=${traffic}, OrganicKw=${organicKeywords}`);
    } catch (err: any) {
      log.error(`Failed to extract metrics for ${domain}: ${err.message}`);
    }

    // Extract backlinks by counting rows with Page AS > 30 on the detail page
    const backlinkCount = await this.extractBacklinksCount(page, domain);

    // Navigate back to overview so keyword extraction can proceed
    const baseUrl = page.url().split('/analytics/')[0];
    const overviewUrl = `${baseUrl}/analytics/overview/?q=${encodeURIComponent(domain)}&searchType=domain&db=in`;
    await page.goto(overviewUrl, { timeout: 30000 });
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(3000);

    return {
      domain,
      authority_score: authScore,
      organic_traffic: traffic,
      organic_keywords: organicKeywords,
      backlinks: backlinkCount,
      top_keywords: [],
      top_10_keywords_count: 0,
    };
  }

  private async extractTopKeywords(page: Page, domain: string): Promise<KeywordExtractionResult> {
    log.info(`Extracting top keywords for: ${domain}`);
    let top10Count = 0;

    // Navigate to Organic Rankings
    try {
      await page.locator('a[data-path="overview.summary.click_organic_search_keywords"]').click({ timeout: 5000 });
    } catch {
      log.warn(`Could not navigate to Organic Rankings for ${domain}. Skipping keywords.`);
      return { keywords: [], top10_count: 0 };
    }

    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(3000);

    // Apply Positions: Top 10 filter
    try {
      await page.locator('button[data-ui-name="FilterTrigger.TriggerButton"][placeholder="Positions"]').click({ timeout: 5000 });
      await page.waitForTimeout(1000);
      await page.locator('div[data-ui-name="DropdownMenu.Item"][value="0-10"]').click({ timeout: 5000 });
      await page.waitForTimeout(1000);
      await page.locator('button[data-ui-name="Button"][data-at="qf-apply-range"]').click({ timeout: 3000 });
      await page.waitForTimeout(2000);
      log.info('Applied filter: Positions Top 10');
    } catch (err: any) {
      log.warn(`Could not apply Top 10 filter: ${err.message}`);
    }

    // Scrape Top 10 keyword count
    try {
      const countText = await page.locator('span[data-at="summary-value"]').first().innerText({ timeout: 5000 });
      const cleaned = countText.trim().replace(/,/g, '');
      if (cleaned.toUpperCase().includes('K')) {
        top10Count = Math.round(parseFloat(cleaned.toUpperCase().replace('K', '')) * 1000);
      } else if (cleaned.toUpperCase().includes('M')) {
        top10Count = Math.round(parseFloat(cleaned.toUpperCase().replace('M', '')) * 1000000);
      } else {
        top10Count = Math.round(parseFloat(cleaned));
      }
      log.info(`Top 10 keywords count: ${top10Count}`);
    } catch (err: any) {
      log.warn(`Could not scrape Top 10 keyword count: ${err.message}`);
    }

    // Apply Intent filter: Commercial + Transactional
    try {
      await page.locator('button[data-ui-name="FilterTrigger.TriggerButton"][placeholder="Intent"]').click({ timeout: 5000 });
      await page.waitForTimeout(1000);
      await page.locator('div[data-ui-name="Select.Option"][value="commercial"]').click({ timeout: 3000 });
      await page.waitForTimeout(500);
      await page.locator('div[data-ui-name="Select.Option"][value="transactional"]').click({ timeout: 3000 });
      await page.waitForTimeout(500);
      await page.locator('button[data-ui-name="Button"][data-at="qf-apply"]').click({ timeout: 3000 });
      await page.waitForTimeout(2000);
      log.info('Applied filter: Intent → Commercial + Transactional');
    } catch (err: any) {
      log.warn(`Could not apply Intent filter: ${err.message}`);
    }

    // Apply SERP Features: Not on SERP → Image (retry up to 3 times)
    let serpApplied = false;
    for (let attempt = 1; attempt <= 3 && !serpApplied; attempt++) {
      try {
        await page.locator('button[data-ui-name="FilterTrigger.TriggerButton"][placeholder="SERP Features"]').click({ timeout: 5000 });
        await page.waitForTimeout(1000);

        const notOnSerp = page.locator('div[data-ui-name="DropdownMenu.Item"][data-at="not_on_serp"]');
        await notOnSerp.hover({ timeout: 5000 });
        await page.waitForTimeout(1500);

        const subInput = page.locator('input[data-ui-name="Input.Value"]').last();
        await subInput.fill('image', { timeout: 3000 });
        await page.waitForTimeout(1000);

        const imageOption = page.locator('div[data-ui-name="DropdownMenu.Item"]').filter({ hasText: /Image/i });
        const imageCount = await imageOption.count();

        if (imageCount > 0) {
          await imageOption.first().click({ timeout: 5000 });
          await page.waitForTimeout(2000);
          log.info('Applied filter: SERP Features → Not on SERP → Image');
          serpApplied = true;
        } else {
          log.warn(`SERP Image option not found (attempt ${attempt}/3). Retrying...`);
          await page.keyboard.press('Escape');
          await page.waitForTimeout(1500);
        }
      } catch (err: any) {
        log.warn(`SERP Features filter attempt ${attempt}/3 failed: ${err.message}`);
        await page.keyboard.press('Escape').catch(() => {});
        await page.waitForTimeout(1500);
      }
    }
    if (!serpApplied) {
      log.warn('SERP Features filter skipped after 3 failed attempts. No unfiltered fallback.');
    }

    // Apply Advanced filters: location keyword
    if (this.location) {
      try {
        await page.locator('button', { hasText: 'Advanced filters' }).first().click({ timeout: 5000 });
        await page.waitForTimeout(1000);
        await page.locator('input[data-ui-name="Input.Value"][name="filters.0.value"]').fill(this.location);
        await page.waitForTimeout(500);
        await page.locator('button[data-ui-name="Button"][data-at="qf-apply-advanced"]').click({ timeout: 3000 });
        await page.waitForTimeout(3000);
        log.info(`Applied location filter: '${this.location}'`);
      } catch (err: any) {
        log.warn(`Could not apply location filter: ${err.message}`);
      }
    }

    // Scrape keyword table row-by-row
    const keywords: KeywordEntry[] = [];
    try {
      // Wait for table to stabilize after filters
      await page.waitForTimeout(5000);
      await page.waitForSelector('div[role="row"]', { timeout: 10000 }).catch(() => null);
      await page.waitForTimeout(2000);

      // SEMRush uses div[role="row"] — only pick rows that contain a keyword link
      const rows = page.locator('div[role="row"]').filter({ has: page.locator('a[data-at="display-keyword"]') });
      const rowCount = await rows.count();
      log.info(`Found ${rowCount} keyword rows in filtered table`);

      for (let i = 0; i < rowCount; i++) {
        try {
          const row = rows.nth(i);

          // Extract keyword from this row
          const kwEl = row.locator('a[data-at="display-keyword"] span[data-ui-name="Link.Text"]');
          const kwExists = await kwEl.count();
          if (kwExists === 0) continue;
          const keyword = (await kwEl.first().innerText({ timeout: 3000 })).trim();
          if (!keyword) continue;

          // Extract volume directly from div[name="volume"] and parse (e.g. "5.4K" → 5400)
          let volume: string | number = 0;
          try {
            const volEl = row.locator('div[name="volume"]');
            if (await volEl.count() > 0) {
              const volText = (await volEl.first().innerText({ timeout: 3000 })).trim().replace(/,/g, '');
              const match = volText.match(/([\d.]+)\s*(K|M|B)?/i);
              if (match) {
                let num = parseFloat(match[1]);
                const suffix = (match[2] || '').toUpperCase();
                if (suffix === 'K') num *= 1000;
                else if (suffix === 'M') num *= 1000000;
                else if (suffix === 'B') num *= 1000000000;
                volume = Math.round(num);
              }
            }
          } catch { /* default 0 */ }

          // Extract position directly from div[name="position"] (text like "8")
          let position = 99;
          try {
            const posEl = row.locator('div[name="position"]');
            if (await posEl.count() > 0) {
              position = parseInt((await posEl.first().innerText({ timeout: 3000 })).trim()) || 99;
            }
          } catch { /* default 99 */ }

          keywords.push({ keyword, volume, position });
        } catch { continue; }
      }
    } catch (err: any) {
      log.error(`Could not scrape keyword table for ${domain}: ${err.message}`);
    }

    log.info(`All keywords for ${domain} (${keywords.length} total)`);

    return { keywords, top10_count: top10Count };
  }

  private filterRelevantKeywords(keywords: KeywordEntry[]): KeywordEntry[] {
    if (!keywords.length) return [];

    const serviceWords = this.service ? this.service.split(' ').filter((w) => w.length > 2) : [];
    const locationWords = this.location ? this.location.split(' ').filter((w) => w.length > 2) : [];

    const scored = keywords.map((kw) => {
      const kwLower = kw.keyword.toLowerCase();
      let score = 0;

      if (serviceWords.some((w) => kwLower.includes(w))) score += 10;
      if (locationWords.some((w) => kwLower.includes(w))) score += 5;

      const pos = kw.position || 99;
      if (pos <= 3) score += 5;
      else if (pos <= 5) score += 3;
      else if (pos <= 10) score += 1;

      return { ...kw, relevance_score: score };
    });

    scored.sort((a, b) => (b.relevance_score! - a.relevance_score!) || (a.position - b.position));
    return scored;
  }

  async extract(domains: string[]): Promise<SeoMetrics[]> {
    if (!SEOSHOP_USERNAME) {
      log.warn('No credentials — returning mock data');
      return domains.map((d) => ({
        domain: d, authority_score: 30, organic_traffic: 500,
        organic_keywords: 0, backlinks: 0, top_keywords: [], top_10_keywords_count: 0,
      }));
    }

    const extractedData: SeoMetrics[] = [];

    try {
      const browser = await browserService.connect();
      const context = browser.contexts()[0];
      const page = await context.newPage();

      let semrushPage: Page | null = null;

      try {
        await this.login(page);
        semrushPage = await this.navigateToSemrush(page, context);

        for (let i = 0; i < domains.length; i++) {
          const domain = domains[i];
          if (this.isSessionExpired(page)) {
            log.info('Session expired. Re-authenticating...');
            if (semrushPage && !semrushPage.isClosed()) await semrushPage.close();
            await this.login(page);
            semrushPage = await this.navigateToSemrush(page, context);
          }

          // Retry loop: on error, switch to a different server and retry (max 2 retries)
          let success = false;
          for (let attempt = 1; attempt <= 3 && !success; attempt++) {
            try {
              // isFirst only applies on the very first attempt of the first domain
              const isFirst = i === 0 && attempt === 1;
              const metrics = await this.extractMetricsForDomain(semrushPage!, domain, isFirst);
              const kwResult = await this.extractTopKeywords(semrushPage!, domain);
              metrics.top_keywords = this.filterRelevantKeywords(kwResult.keywords);
              metrics.top_10_keywords_count = kwResult.top10_count;
              extractedData.push(metrics);
              success = true;
            } catch (err: any) {
              log.warn(`Error extracting ${domain} (attempt ${attempt}/3): ${err.message}`);
              if (attempt < 3) {
                log.info(`Switching to a different Semrush server for ${domain}...`);
                try {
                  if (semrushPage && !semrushPage.isClosed()) await semrushPage.close();
                  semrushPage = await this.navigateToSemrush(page, context);
                } catch (switchErr: any) {
                  log.error(`Server switch failed: ${switchErr.message}`);
                  break;
                }
              } else {
                log.error(`Giving up on ${domain} after 3 attempts`);
              }
            }
          }
        }
      } catch (err: any) {
        log.error(`Critical error during extraction: ${err.message}`);
      } finally {
        if (!page.isClosed()) await page.close();
        if (semrushPage && !semrushPage.isClosed()) await semrushPage.close();
      }
    } catch (err: any) {
      log.error(`Browser connection failed: ${err.message}`);
    }

    return extractedData;
  }
}
