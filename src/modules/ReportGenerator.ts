import fs from 'fs';
import path from 'path';
import Handlebars from 'handlebars';
import { chromium } from 'playwright';
import { createModuleLogger } from '../config/logger';
import { VIEWS_DIR, OUTPUT_DIR, PUBLIC_DIR } from '../config/settings';
import { BusinessData, ProcessedData, Insights } from '../types';

const log = createModuleLogger('ReportGenerator');

// Register Handlebars helpers
Handlebars.registerHelper('int', (val: any) => parseInt(val) || 0);
Handlebars.registerHelper('floor', (val: any) => Math.floor(parseFloat(val) || 0));
Handlebars.registerHelper('join', (arr: any[], sep: string) => Array.isArray(arr) ? arr.join(sep) : '');
Handlebars.registerHelper('defaultVal', (val: any, fallback: any) => val ?? fallback);
Handlebars.registerHelper('take', (arr: any[], n: number) => Array.isArray(arr) ? arr.slice(0, n) : []);
Handlebars.registerHelper('eq', (a: any, b: any) => a === b);
Handlebars.registerHelper('neq', (a: any, b: any) => a !== b);
Handlebars.registerHelper('gt', (a: any, b: any) => a > b);
Handlebars.registerHelper('gte', (a: any, b: any) => a >= b);
Handlebars.registerHelper('lt', (a: any, b: any) => a < b);
Handlebars.registerHelper('and', (a: any, b: any) => a && b);
Handlebars.registerHelper('or', (...args: any[]) => args.slice(0, -1).some(Boolean));
Handlebars.registerHelper('not', (a: any) => !a);
Handlebars.registerHelper('length', (arr: any) => Array.isArray(arr) ? arr.length : 0);

Handlebars.registerHelper('stars', (rating: number) => {
  const full = Math.floor(rating || 0);
  let html = '';
  for (let i = 0; i < full; i++) html += '★';
  for (let i = full; i < 5; i++) html += '☆';
  return new Handlebars.SafeString(html);
});

Handlebars.registerHelper('findClient', (competitors: any[], website: string) => {
  if (!website || !Array.isArray(competitors)) return null;
  return competitors.find((c: any) => c.domain === website) || null;
});

Handlebars.registerHelper('json', (obj: any) => JSON.stringify(obj));

Handlebars.registerHelper('formatNum', (val: any) => {
  const num = parseFloat(val) || 0;
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return String(Math.floor(num));
});

Handlebars.registerHelper('unique', (arr: any[]) => {
  if (!Array.isArray(arr)) return [];
  return [...new Set(arr)];
});

Handlebars.registerHelper('multiply', (a: any, b: any) => (parseFloat(a) || 0) * (parseFloat(b) || 0));

Handlebars.registerHelper('lookupInsight', (insights: any, domain: string) => {
  if (!insights || !insights.competitor_insights || !domain) return null;
  return insights.competitor_insights[domain] || null;
});

Handlebars.registerHelper('range', (n: number) => {
  return Array.from({ length: Math.floor(n || 0) }, (_, i) => i);
});

Handlebars.registerHelper('ifCond', function (this: any, v1: any, operator: string, v2: any, options: any) {
  switch (operator) {
    case '==': return v1 == v2 ? options.fn(this) : options.inverse(this);
    case '===': return v1 === v2 ? options.fn(this) : options.inverse(this);
    case '!=': return v1 != v2 ? options.fn(this) : options.inverse(this);
    case '>': return v1 > v2 ? options.fn(this) : options.inverse(this);
    case '<': return v1 < v2 ? options.fn(this) : options.inverse(this);
    case '>=': return v1 >= v2 ? options.fn(this) : options.inverse(this);
    case '<=': return v1 <= v2 ? options.fn(this) : options.inverse(this);
    case '&&': return v1 && v2 ? options.fn(this) : options.inverse(this);
    case '||': return v1 || v2 ? options.fn(this) : options.inverse(this);
    default: return options.inverse(this);
  }
});

export class ReportGenerator {
  private businessData: BusinessData;
  private processedData: ProcessedData;
  private insights: Insights;
  private keywordSelections: Record<string, string[]>;

  constructor(businessData: BusinessData, processedData: ProcessedData, insights: Insights, keywordSelections: Record<string, string[]> = {}) {
    this.businessData = businessData;
    this.processedData = processedData;
    this.insights = insights;
    this.keywordSelections = keywordSelections;
  }

  private loadUsherMediaLogo(): string {
    const logoPath = path.join(PUBLIC_DIR, 'assets', 'Usher media lo9go.png');
    try {
      const buf = fs.readFileSync(logoPath);
      return `data:image/png;base64,${buf.toString('base64')}`;
    } catch {
      log.warn('Usher Media logo not found at: ' + logoPath);
      return '';
    }
  }

  renderHtml(): string {
    log.info('Rendering report HTML...');
    const templatePath = path.join(VIEWS_DIR, 'report_template.hbs');
    const templateSource = fs.readFileSync(templatePath, 'utf-8');
    const template = Handlebars.compile(templateSource);

    // Build client ranking keywords from selections
    const clientDomain = this.businessData.website || '';
    const selectedKws = this.keywordSelections[clientDomain] || [];
    const clientComp = this.processedData.competitors.find(c => c.domain === clientDomain);
    const kwMap = new Map((clientComp?.top_keywords || []).map(k => [k.keyword, k]));
    const client_ranking_keywords = selectedKws
      .filter(kw => kwMap.has(kw))
      .map(kw => kwMap.get(kw)!)
      .sort((a, b) => (a.position || 999) - (b.position || 999));

    return template({
      business: this.businessData,
      data: this.processedData,
      insights: this.insights,
      usher_logo: this.loadUsherMediaLogo(),
      client_ranking_keywords,
    });
  }

  static async generatePdfFromHtml(htmlContent: string): Promise<string> {
    const tempHtmlPath = path.join(OUTPUT_DIR, 'temp_report.html');
    fs.writeFileSync(tempHtmlPath, htmlContent, 'utf-8');

    const pdfPath = path.join(OUTPUT_DIR, 'seo_zero_report.pdf');
    log.info(`Generating PDF at ${pdfPath}...`);

    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    await page.goto(`file://${tempHtmlPath}`);
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
      printBackground: true,
    });

    await browser.close();

    if (fs.existsSync(tempHtmlPath)) fs.unlinkSync(tempHtmlPath);

    log.info('PDF generated successfully');
    return pdfPath;
  }
}
