import { chromium, Browser, BrowserContext, Page } from 'playwright';
import { createModuleLogger } from '../config/logger';

const log = createModuleLogger('Browser');

/**
 * Singleton service managing the Playwright CDP connection to the living Chrome browser.
 * All modules share one connection instead of creating separate ones.
 */
class BrowserService {
  private browser: Browser | null = null;

  async connect(): Promise<Browser> {
    if (this.browser && this.browser.isConnected()) {
      return this.browser;
    }

    log.info('Connecting to Chrome on port 9222...');
    try {
      this.browser = await chromium.connectOverCDP('http://localhost:9222');
      log.info('Connected to Chrome successfully');
      return this.browser;
    } catch (err) {
      log.error('Failed to connect to Chrome. Make sure Chrome is running with --remote-debugging-port=9222');
      throw new Error(
        'Cannot connect to Chrome. Start it with:\n' +
        '/Applications/Google\\ Chrome.app/Contents/MacOS/Google\\ Chrome --remote-debugging-port=9222 --user-data-dir="/tmp/chrome_dev_test"'
      );
    }
  }

  async getContext(): Promise<BrowserContext> {
    const browser = await this.connect();
    const contexts = browser.contexts();
    if (contexts.length === 0) {
      throw new Error('No browser context available');
    }
    return contexts[0];
  }

  async newPage(): Promise<Page> {
    const context = await this.getContext();
    return context.newPage();
  }

  async disconnect(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      log.info('Disconnected from Chrome');
    }
  }

  isConnected(): boolean {
    return this.browser !== null && this.browser.isConnected();
  }
}

export const browserService = new BrowserService();
