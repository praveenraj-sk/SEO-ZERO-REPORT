import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

dotenv.config();

export const APP_NAME = 'SEO Zero';
export const VERSION = '1.0.0';

export const SERPAPI_KEY = process.env.SERPAPI_KEY || '';
export const PAGESPEED_API_KEY = process.env.PAGESPEED_API_KEY || '';
export const GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY || '';
export const SEOSHOP_USERNAME = process.env.SEOSHOP_USERNAME || '';
export const SEOSHOP_PASSWORD = process.env.SEOSHOP_PASSWORD || '';
export const SEMRUSH_TIMEOUT_MINUTES = parseInt(process.env.SEMRUSH_TIMEOUT_MINUTES || '14');
export const PORT = parseInt(process.env.PORT || '5000');

export const BASE_DIR = path.resolve(__dirname, '../..');
export const VIEWS_DIR = path.join(BASE_DIR, 'views');
export const OUTPUT_DIR = path.join(BASE_DIR, 'output');
export const PUBLIC_DIR = path.join(BASE_DIR, 'public');

export const DATABASE_URL = process.env.DATABASE_URL || '';

// Ensure output directory exists
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}
