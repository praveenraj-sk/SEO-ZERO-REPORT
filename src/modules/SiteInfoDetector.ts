import { BrowserContext, Page } from 'playwright';
import axios from 'axios';
import { createModuleLogger } from '../config/logger';
import { browserService } from '../services/BrowserService';
import { SiteInfoResult } from '../types';
import { getUrlVariations } from '../utils/urlHelper';
import { fetchSitemapData } from './onpage/SitemapChecker';

// Area dictionary — neighborhoods/localities for major Indian cities
const AREA_DICTIONARY: Record<string, string[]> = {
  // Tamil Nadu
  chennai: [
    'adyar', 'velachery', 'anna nagar', 't nagar', 'mylapore', 'omr', 'ecr', 'tambaram', 'guindy',
    'porur', 'sholinganallur', 'perambur', 'kilpauk', 'nungambakkam', 'thiruvanmiyur', 'besant nagar',
    'kotturpuram', 'chromepet', 'pallavaram', 'medavakkam', 'perungudi', 'thoraipakkam', 'siruseri',
    'kelambakkam', 'mahabalipuram', 'ambattur', 'avadi', 'kolathur', 'villivakkam', 'mogappair',
    'ashok nagar', 'west mambalam', 'kodambakkam', 'vadapalani', 'saligramam', 'virugambakkam',
    'alwarpet', 'raja annamalai puram', 'royapettah', 'egmore', 'chetpet', 'gopalapuram',
    'teynampet', 'thousand lights', 'triplicane', 'george town', 'tondiarpet', 'washermanpet',
    'manali', 'ennore', 'tiruvottiyur', 'madhavaram', 'puzhal', 'red hills', 'poonamallee',
    'mangadu', 'kundrathur', 'pammal', 'anakaputhur', 'pallikaranai', 'nanganallur', 'adambakkam',
    'alandur', 'st thomas mount', 'palavakkam', 'neelankarai', 'injambakkam', 'sholinganallur',
    'karapakkam', 'navalur', 'padur', 'thalambur', 'urapakkam', 'guduvanchery', 'vandalur',
    'mudichur', 'selaiyur', 'east tambaram', 'west tambaram', 'madipakkam', 'keelkattalai',
    'nanmangalam', 'chitlapakkam', 'hasthinapuram', 'rajakilpakkam', 'kovilambakkam',
    'purasawalkam', 'ayanavaram', 'arumbakkam', 'koyambedu', 'aminjikarai', 'shenoy nagar',
    'anna nagar east', 'anna nagar west', 'thirumangalam', 'nerkundram', 'maduravoyal', 'valasaravakkam',
    'ramapuram', 'manapakkam', 'nandambakkam', 'mugalivakkam', 'kovur', 'perungalathur',
    'sembakkam', 'vengaivasal', 'ottiyambakkam', 'chengalpattu', 'mamallapuram',
  ],
  coimbatore: [
    'rs puram', 'gandhipuram', 'peelamedu', 'singanallur', 'saibaba colony', 'race course',
    'town hall', 'hope college', 'ganapathy', 'saravanampatti', 'vadavalli', 'thudiyalur',
    'kalapatti', 'sulur', 'kuniyamuthur', 'podanur', 'ukkadam', 'selvapuram',
  ],
  madurai: [
    'anna nagar', 'kk nagar', 'thirunagar', 'goripalayam', 'periyar bus stand', 'mattuthavani',
    'vilangudi', 'pasumalai', 'thiruparankundram', 'melur', 'usilampatti', 'vadipatti',
  ],

  // Karnataka
  bangalore: [
    'hsr', 'koramangala', 'whitefield', 'indiranagar', 'jayanagar', 'jp nagar', 'electronic city',
    'marathahalli', 'bellandur', 'sarjapur', 'hebbal', 'yelahanka', 'bannerghatta', 'rajajinagar',
    'malleshwaram', 'basavanagudi', 'btm', 'bommanahalli', 'kanakapura', 'sahakar nagar',
    'bagalur', 'manyata', 'dollars colony', 'rmv', 'sadashivanagar', 'sanjaynagar', 'rt nagar',
    'hennur', 'kalyan nagar', 'kammanahalli', 'banaswadi', 'ramamurthy nagar', 'kr puram',
    'mahadevapura', 'kundalahalli', 'brookefield', 'kadugodi', 'hoodi', 'varthur', 'harlur',
    'haralur', 'ambalipura', 'carmelaram', 'dommasandra', 'chandapura', 'anekal', 'attibele',
    'begur', 'hulimavu', 'arekere', 'gottigere', 'bilekahalli', 'banashankari', 'kumaraswamy layout',
    'uttarahalli', 'kengeri', 'rajarajeshwari nagar', 'nagarbhavi', 'vijayanagar', 'magadi road',
    'yeshwanthpur', 'peenya', 'jalahalli', 'dasarahalli', 'nagawara', 'thanisandra', 'jakkur',
    'sahakara nagar', 'vidyaranyapura', 'yelahanka new town', 'devanahalli', 'doddaballapur',
    'hoskote', 'anekal', 'bidadi', 'nelamangala', 'ramanagara',
    'frazer town', 'cox town', 'ulsoor', 'richmond town', 'shivajinagar', 'commercial street',
    'mg road', 'brigade road', 'lavelle road', 'vittal mallya road', 'cunningham road',
  ],
  bengaluru: [
    'hsr', 'koramangala', 'whitefield', 'indiranagar', 'jayanagar', 'jp nagar', 'electronic city',
    'marathahalli', 'bellandur', 'sarjapur', 'hebbal', 'yelahanka', 'bannerghatta', 'sahakar nagar',
    'bagalur', 'manyata', 'dollars colony', 'rmv', 'sadashivanagar', 'hennur', 'kalyan nagar',
    'mahadevapura', 'brookefield', 'varthur', 'harlur', 'banashankari', 'rajajinagar',
    'malleshwaram', 'basavanagudi', 'btm', 'bommanahalli', 'yeshwanthpur', 'peenya',
  ],

  // Maharashtra
  mumbai: [
    'andheri', 'bandra', 'juhu', 'powai', 'malad', 'goregaon', 'borivali', 'lokhandwala',
    'worli', 'lower parel', 'dadar', 'thane', 'navi mumbai', 'vashi', 'kharghar',
    'bkc', 'kurla', 'ghatkopar', 'vikhroli', 'mulund', 'bhandup', 'nahur', 'kanjurmarg',
    'chembur', 'wadala', 'sion', 'matunga', 'mahim', 'prabhadevi', 'elphinstone',
    'parel', 'chinchpokli', 'byculla', 'mazgaon', 'colaba', 'fort', 'churchgate', 'nariman point',
    'marine drive', 'malabar hill', 'girgaon', 'grant road', 'mahalaxmi', 'tardeo',
    'kandivali', 'dahisar', 'mira road', 'bhayander', 'vasai', 'virar', 'nalasopara',
    'versova', 'oshiwara', 'jogeshwari', 'santacruz', 'vile parle', 'khar',
    'panvel', 'airoli', 'ghansoli', 'kopar khairane', 'turbhe', 'sanpada', 'nerul', 'belapur',
    'seawoods', 'ulwe', 'kamothe', 'kalamboli', 'taloja',
  ],
  pune: [
    'kharadi', 'hinjewadi', 'wakad', 'baner', 'koregaon park', 'viman nagar', 'hadapsar',
    'magarpatta', 'aundh', 'shivajinagar', 'deccan', 'fc road', 'jm road', 'karve nagar',
    'kothrud', 'bavdhan', 'pashan', 'sus', 'mahalunge', 'balewadi', 'pimple saudagar',
    'pimple nilakh', 'pimple gurav', 'ravet', 'pradhikaran', 'nigdi', 'chinchwad', 'pimpri',
    'akurdi', 'bhosari', 'moshi', 'chakan', 'talegaon', 'lonavala',
    'kalyani nagar', 'yerawada', 'mundhwa', 'manjri', 'fursungi', 'undri', 'pisoli',
    'kondhwa', 'katraj', 'bibvewadi', 'sinhagad road', 'dhankawadi', 'ambegaon',
    'warje', 'karvenagar', 'erandwane', 'model colony', 'law college road',
    'boat club road', 'camp', 'mg road', 'east street', 'sassoon road',
  ],
  nagpur: [
    'dharampeth', 'sitabuldi', 'sadar', 'civil lines', 'ramdaspeth', 'seminary hills',
    'pratap nagar', 'manewada', 'wardha road', 'hingna', 'koradi', 'kamptee',
  ],

  // Delhi NCR
  delhi: [
    'greater kailash', 'vasant kunj', 'dwarka', 'rohini', 'saket', 'lajpat nagar',
    'defence colony', 'south extension', 'karol bagh', 'connaught place',
    'noida', 'gurgaon', 'gurugram', 'faridabad', 'ghaziabad', 'greater noida',
    'hauz khas', 'green park', 'malviya nagar', 'sarojini nagar', 'ina', 'safdarjung',
    'vasant vihar', 'munirka', 'r k puram', 'mehrauli', 'chattarpur', 'satbari',
    'janakpuri', 'rajouri garden', 'punjabi bagh', 'patel nagar', 'kirti nagar',
    'pitampura', 'shalimar bagh', 'model town', 'gtb nagar', 'kamla nagar', 'civil lines',
    'preet vihar', 'laxmi nagar', 'mayur vihar', 'patparganj', 'ip extension', 'anand vihar',
    'ashok vihar', 'paschim vihar', 'vikaspuri', 'uttam nagar', 'najafgarh', 'palam',
    'nehru place', 'kalkaji', 'cr park', 'east of kailash', 'new friends colony', 'okhla',
    'south delhi', 'north delhi', 'east delhi', 'west delhi', 'central delhi', 'new delhi',
    'chandni chowk', 'old delhi', 'paharganj', 'rajendra place', 'jhandewalan',
  ],
  gurgaon: [
    'sector 14', 'sector 17', 'sector 29', 'sector 43', 'sector 44', 'sector 45',
    'sector 49', 'sector 56', 'sector 57', 'sector 62', 'sector 65', 'sector 72',
    'dlf phase 1', 'dlf phase 2', 'dlf phase 3', 'dlf phase 4', 'dlf phase 5',
    'sushant lok', 'golf course road', 'mg road', 'cyber city', 'udyog vihar',
    'sohna road', 'manesar', 'palam vihar', 'south city', 'nirvana country',
  ],
  gurugram: [
    'sector 14', 'sector 29', 'sector 43', 'sector 56', 'sector 57', 'sector 72',
    'dlf phase 1', 'dlf phase 2', 'dlf phase 3', 'golf course road', 'cyber city',
    'sohna road', 'manesar', 'sushant lok', 'nirvana country',
  ],
  noida: [
    'sector 15', 'sector 16', 'sector 18', 'sector 25', 'sector 37', 'sector 44',
    'sector 50', 'sector 62', 'sector 63', 'sector 75', 'sector 76', 'sector 77',
    'sector 78', 'sector 104', 'sector 128', 'sector 137', 'sector 142', 'sector 150',
    'greater noida', 'noida extension', 'gaur city', 'pari chowk', 'knowledge park',
  ],

  // Telangana
  hyderabad: [
    'jubilee hills', 'banjara hills', 'hitech city', 'madhapur', 'gachibowli', 'kondapur',
    'kukatpally', 'secunderabad', 'nalagandla', 'sainikpuri',
    'ameerpet', 'begumpet', 'somajiguda', 'punjagutta', 'lakdi ka pul', 'nampally',
    'abids', 'charminar', 'dilsukhnagar', 'lb nagar', 'vanasthalipuram', 'hayathnagar',
    'uppal', 'tarnaka', 'nacharam', 'habsiguda', 'ecil', 'kapra', 'malkajgiri',
    'alwal', 'kompally', 'medchal', 'shamirpet', 'bowenpally', 'trimulgherry',
    'miyapur', 'chandanagar', 'lingampally', 'manikonda', 'nanakramguda', 'financial district',
    'kokapet', 'narsingi', 'puppalaguda', 'gandipet', 'shamshabad', 'rajendranagar',
    'attapur', 'mehdipatnam', 'tolichowki', 'masab tank', 'khairatabad',
    'sr nagar', 'erragadda', 'sanath nagar', 'balanagar', 'jeedimetla', 'bachupally',
  ],

  // West Bengal
  kolkata: [
    'salt lake', 'new town', 'rajarhat', 'park street', 'camac street', 'ballygunge',
    'gariahat', 'rashbehari', 'southern avenue', 'lake gardens', 'jadavpur', 'garia',
    'narendrapur', 'sonarpur', 'baruipur', 'behala', 'thakurpukur', 'joka',
    'alipore', 'bhowanipore', 'hazra', 'kalighat', 'tollygunge', 'new alipore',
    'howrah', 'shibpur', 'belur', 'liluah', 'dum dum', 'barasat', 'barrackpore',
    'esplanade', 'dalhousie', 'bara bazar', 'sealdah', 'ultadanga', 'phoolbagan',
    'em bypass', 'ruby', 'anandapur', 'mukundapur', 'santoshpur',
  ],

  // Gujarat
  ahmedabad: [
    'navrangpura', 'satellite', 'prahlad nagar', 'sg highway', 'vastrapur', 'bodakdev',
    'thaltej', 'ambli', 'jodhpur', 'shilaj', 'bopal', 'south bopal', 'ghuma',
    'science city', 'sola', 'gota', 'chandkheda', 'motera', 'sabarmati', 'gandhinagar',
    'maninagar', 'isanpur', 'vastral', 'naroda', 'nikol', 'odhav',
    'cg road', 'ashram road', 'law garden', 'paldi', 'ellis bridge', 'usmanpura',
    'shahibaug', 'kalupur', 'relief road', 'bapunagar',
  ],
  surat: [
    'vesu', 'adajan', 'piplod', 'pal', 'althan', 'bhatar', 'athwa', 'parle point',
    'ghod dod road', 'ring road', 'city light', 'dumas', 'magdalla',
    'varachha', 'katargam', 'udhna', 'sachin', 'pandesara', 'limbayat',
  ],

  // Rajasthan
  jaipur: [
    'malviya nagar', 'vaishali nagar', 'mansarovar', 'raja park', 'tilak nagar',
    'tonk road', 'ajmer road', 'jhotwara', 'sikar road', 'gopalpura', 'sanganer',
    'jagatpura', 'sitapura', 'pratap nagar', 'durgapura', 'sodala', 'lal kothi',
    'c scheme', 'mi road', 'bani park', 'civil lines', 'ashok nagar',
  ],

  // Madhya Pradesh
  indore: [
    'vijay nagar', 'palasia', 'sapna sangeeta', 'mg road', 'rajwada', 'sarwate bus stand',
    'bhawarkuan', 'ab road', 'ring road', 'rau', 'mhow', 'super corridor',
    'nipania', 'bicholi hapsi', 'silicon city', 'scheme 78', 'scheme 54',
  ],
  bhopal: [
    'mp nagar', 'arera colony', 'shamla hills', 'habibganj', 'kolar road', 'hoshangabad road',
    'bairagarh', 'mandideep', 'misrod', 'ayodhya nagar', 'shahpura', 'govindpura',
  ],

  // Kerala
  kochi: [
    'ernakulam', 'fort kochi', 'mattancherry', 'edappally', 'kakkanad', 'vyttila',
    'palarivattom', 'kaloor', 'mg road', 'marine drive', 'aluva', 'angamaly',
    'tripunithura', 'thripunithura', 'kalamassery', 'thrikkakara', 'infopark',
  ],
  trivandrum: [
    'technopark', 'kazhakkoottam', 'sreekaryam', 'pattom', 'kowdiar', 'vazhuthacaud',
    'thampanoor', 'east fort', 'palayam', 'statue', 'vellayambalam', 'sasthamangalam',
    'poojappura', 'kesavadasapuram', 'ulloor', 'medical college',
  ],
  thiruvananthapuram: [
    'technopark', 'kazhakkoottam', 'sreekaryam', 'pattom', 'kowdiar', 'vazhuthacaud',
    'thampanoor', 'palayam', 'vellayambalam', 'ulloor',
  ],

  // Bihar
  patna: [
    'patliputra', 'boring road', 'kankarbagh', 'rajendra nagar', 'danapur',
    'bailey road', 'exhibition road', 'fraser road', 'budha marg', 'ashok rajpath',
    'gardanibagh', 'anisabad', 'rukanpura', 'shivpuri', 'naubatpur',
    'phulwari sharif', 'saguna more', 'sampatchak', 'jakkanpur', 'khagaul',
  ],

  // Uttar Pradesh
  lucknow: [
    'hazratganj', 'aminabad', 'charbagh', 'gomti nagar', 'indira nagar', 'aliganj',
    'mahanagar', 'rajajipuram', 'alambagh', 'aashiana', 'jankipuram', 'vikas nagar',
    'sushant golf city', 'shaheed path', 'faizabad road', 'kanpur road',
  ],

  // Chandigarh
  chandigarh: [
    'sector 8', 'sector 9', 'sector 10', 'sector 11', 'sector 15', 'sector 17',
    'sector 22', 'sector 26', 'sector 34', 'sector 35', 'sector 43', 'sector 44',
    'manimajra', 'panchkula', 'mohali', 'zirakpur', 'kharar',
  ],
};

const log = createModuleLogger('SiteInfoDetector');

export class SiteInfoDetector {
  private domains: string[];
  private location: string;

  constructor(domains: string[], location: string = '') {
    this.domains = domains;
    this.location = location.toLowerCase().trim();
  }

  private async loadPage(context: BrowserContext, domain: string): Promise<Page | null> {
    let page: Page | null = null;
    for (const tryUrl of getUrlVariations(domain)) {
      try {
        if (page) await page.close();
        page = await context.newPage();
        await page.goto(tryUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForTimeout(2000);
        if (!page.url().includes('chrome-error')) return page;
      } catch { continue; }
    }
    if (page) await page.close();
    return null;
  }

  private findOrgName(data: any): string {
    if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
      if ('@graph' in data) {
        for (const item of data['@graph']) {
          const result = this.findOrgName(item);
          if (result) return result;
        }
      }
      let schemaType = data['@type'] || '';
      if (Array.isArray(schemaType)) schemaType = schemaType.join(' ');
      if (['Organization', 'LocalBusiness', 'School', 'EducationalOrganization'].some((t) => schemaType.includes(t))) {
        if (data.name) return String(data.name).trim();
      }
    } else if (Array.isArray(data)) {
      for (const item of data) {
        const result = this.findOrgName(item);
        if (result) return result;
      }
    }
    return '';
  }

  private async detectBusinessName(page: Page, domain: string): Promise<string> {
    // og:site_name
    try {
      const ogName = await page.locator('meta[property="og:site_name"]').getAttribute('content');
      if (ogName?.trim()) return ogName.trim();
    } catch { /* ignore */ }

    // Schema Organization name
    try {
      const schemas = page.locator('script[type="application/ld+json"]');
      const count = await schemas.count();
      for (let i = 0; i < count; i++) {
        const content = await schemas.nth(i).innerText();
        const data = JSON.parse(content);
        const name = this.findOrgName(data);
        if (name) return name;
      }
    } catch { /* ignore */ }

    // Page title
    try {
      let title = (await page.title()).trim();
      if (title) {
        title = title.split(/\s*[|–—-]\s*(?:Home|Official|Website|Homepage).*/i)[0].trim();
        if (title.length > 50) title = title.split(/\s*[|–—-]\s*/)[0].trim();
        if (title) return title;
      }
    } catch { /* ignore */ }

    return domain.split('.')[0].charAt(0).toUpperCase() + domain.split('.')[0].slice(1);
  }

  private async detectLocationPages(domain: string): Promise<{ count: number; description: string; matched_areas: string[]; matched_urls: string[]; is_templated: boolean; template_similarity: number }> {
    if (!this.location) return { count: 0, description: 'No location specified', matched_areas: [], matched_urls: [], is_templated: false, template_similarity: 0 };

    // Build keyword list: city name + all neighborhoods for that city
    const keywords = [this.location];
    const areas = AREA_DICTIONARY[this.location] || [];
    keywords.push(...areas);

    try {
      // Step 1: Resolve base URL (bare vs www)
      let baseUrl = `https://${domain}`;
      try {
        await axios.head(`https://${domain}`, { timeout: 8000, maxRedirects: 5, validateStatus: s => s < 500 });
      } catch {
        baseUrl = `https://www.${domain}`;
      }

      // Step 2: Fetch sitemap
      let sitemapUrl = `${baseUrl}/sitemap.xml`;
      try {
        const robotsResp = await axios.get(`${baseUrl}/robots.txt`, { timeout: 10000 });
        const sitemapMatch = robotsResp.data.match(/Sitemap:\s*(.*)/i);
        if (sitemapMatch) sitemapUrl = sitemapMatch[1].trim();
      } catch { /* use default */ }

      const sitemapResp = await axios.get(sitemapUrl, { timeout: 10000 });
      const xml = sitemapResp.data;

      // Step 2: Get all URLs (handle sitemap index)
      const allUrls: string[] = [];
      const isIndex = xml.includes('<sitemapindex');

      if (isIndex) {
        const subRegex = /<loc>(.*?)<\/loc>/g;
        let match;
        while ((match = subRegex.exec(xml)) !== null) {
          try {
            const subResp = await axios.get(match[1], { timeout: 10000 });
            const urlRegex = /<loc>(.*?)<\/loc>/g;
            let urlMatch;
            while ((urlMatch = urlRegex.exec(subResp.data)) !== null) {
              allUrls.push(urlMatch[1]);
            }
          } catch { continue; }
        }
      } else {
        const urlRegex = /<loc>(.*?)<\/loc>/g;
        let urlMatch;
        while ((urlMatch = urlRegex.exec(xml)) !== null) {
          allUrls.push(urlMatch[1]);
        }
      }

      log.info(`  ${domain}: ${allUrls.length} total URLs from sitemap`);

      // Step 3: Match URL paths (not domain) against location keywords
      const locationUrls: string[] = [];
      const matchedAreas = new Set<string>();

      for (const url of allUrls) {
        // Extract path only — ignore domain to avoid false positives
        // e.g. chennaipublicschool.com/about → only match against "/about"
        let path = '';
        try {
          path = new URL(url).pathname;
        } catch {
          const domainEnd = url.indexOf('/', url.indexOf('//') + 2);
          path = domainEnd > -1 ? url.substring(domainEnd) : '';
        }
        if (!path || path === '/') continue;

        const pathLower = path.toLowerCase().replace(/-/g, ' ').replace(/_/g, ' ');
        for (const kw of keywords) {
          if (pathLower.includes(kw.replace(/ /g, ' '))) {
            locationUrls.push(url);
            matchedAreas.add(kw);
            break;
          }
        }
      }

      const loc = this.location.charAt(0).toUpperCase() + this.location.slice(1);
      const areasArr = Array.from(matchedAreas);

      if (locationUrls.length === 0) {
        log.info(`  No location pages found for ${loc}`);
        return { count: 0, description: `No pages targeting ${loc}`, matched_areas: [], matched_urls: [], is_templated: false, template_similarity: 0 };
      }

      log.info(`  ${locationUrls.length} location pages found (areas: ${areasArr.join(', ')})`);

      // Detect templated/doorway pages: fetch up to 7 sample pages and compare content similarity
      let is_templated = false;
      let template_similarity = 0;
      if (locationUrls.length >= 2) {
        const sampleUrls = locationUrls.slice(0, 7);
        const pageTexts: string[] = [];
        for (const pageUrl of sampleUrls) {
          try {
            const resp = await axios.get(pageUrl, { timeout: 10000, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SEOBot/1.0)' } });
            const html: string = resp.data || '';
            // Strip HTML tags, normalize whitespace
            const text = html.replace(/<script[\s\S]*?<\/script>/gi, '')
              .replace(/<style[\s\S]*?<\/style>/gi, '')
              .replace(/<[^>]+>/g, ' ')
              .toLowerCase()
              .replace(/\s+/g, ' ')
              .trim();
            // Replace all known area keywords with __LOC__ placeholder
            let normalized = text;
            for (const kw of keywords) {
              normalized = normalized.split(kw).join('__loc__');
            }
            pageTexts.push(normalized);
          } catch { /* skip unreachable pages */ }
        }

        if (pageTexts.length >= 2) {
          // Compute pairwise Jaccard similarity and take the average
          const toWordSet = (t: string) => new Set(t.split(' ').filter(w => w.length > 3));
          const jaccard = (a: Set<string>, b: Set<string>): number => {
            const intersection = new Set([...a].filter(w => b.has(w)));
            const union = new Set([...a, ...b]);
            return union.size === 0 ? 0 : intersection.size / union.size;
          };

          let totalSim = 0;
          let pairs = 0;
          for (let i = 0; i < pageTexts.length - 1; i++) {
            for (let j = i + 1; j < pageTexts.length; j++) {
              totalSim += jaccard(toWordSet(pageTexts[i]), toWordSet(pageTexts[j]));
              pairs++;
            }
          }
          const avgSim = pairs > 0 ? totalSim / pairs : 0;
          template_similarity = Math.round(avgSim * 100);
          is_templated = avgSim >= 0.75;
          log.info(`  ${domain}: location page similarity = ${template_similarity}% (templated: ${is_templated})`);
        }
      }

      const description = is_templated
        ? `${locationUrls.length} pages targeting ${loc} area — WARNING: ${template_similarity}% content similarity (possible doorway pages)`
        : `${locationUrls.length} pages targeting ${loc} area (${areasArr.length} neighborhoods)`;

      return {
        count: locationUrls.length,
        description,
        matched_areas: areasArr,
        matched_urls: locationUrls,
        is_templated,
        template_similarity,
      };
    } catch (err: any) {
      log.warn(`  Could not fetch sitemap for ${domain}: ${err.message}`);
      return { count: 0, description: 'No sitemap found', matched_areas: [], matched_urls: [], is_templated: false, template_similarity: 0 };
    }
  }

  private detectSeoPlugin(html: string): string {
    if (html.includes('plugins/wordpress-seo/') || html.includes('<!-- This site is optimized with the Yoast')) return 'Yoast SEO';
    if (html.includes('plugins/seo-by-rankmath/') || html.includes('plugins/rank-math/')) return 'Rank Math';
    if (html.includes('plugins/all-in-one-seo-pack/') || html.includes('plugins/aioseo/')) return 'All in One SEO';
    if (html.includes('plugins/wp-seopress/')) return 'SEOPress';
    return '';
  }

  async detectAll(): Promise<Record<string, SiteInfoResult>> {
    const results: Record<string, SiteInfoResult> = {};
    try {
      const context = await browserService.getContext();

      for (const domain of this.domains) {
        log.info(`Detecting site info: ${domain}`);
        const page = await this.loadPage(context, domain);
        let name: string;
        let seoPlugin = '';
        if (page) {
          name = await this.detectBusinessName(page, domain);
          try {
            const html = await page.content();
            seoPlugin = this.detectSeoPlugin(html);
          } catch { /* ignore */ }
          await page.close();
        } else {
          name = domain.split('.')[0].charAt(0).toUpperCase() + domain.split('.')[0].slice(1);
        }

        const locationInfo = await this.detectLocationPages(domain);

        results[domain] = { business_name: name, seo_plugin: seoPlugin, location_target: locationInfo };
        log.info(`  ${domain}: name=${name}, seo_plugin=${seoPlugin}, location=${JSON.stringify(locationInfo)}`);
      }
    } catch (err: any) {
      log.error(`Site info detection error: ${err.message}`);
      for (const domain of this.domains) {
        if (!(domain in results)) {
          results[domain] = {
            business_name: domain.split('.')[0].charAt(0).toUpperCase() + domain.split('.')[0].slice(1),
            seo_plugin: '',
            location_target: { count: 0, description: 'Error' },
          };
        }
      }
    }
    return results;
  }
}
