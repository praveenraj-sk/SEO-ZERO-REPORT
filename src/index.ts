import app from './app';
import { PORT, APP_NAME, VERSION } from './config/settings';
import logger from './config/logger';
import { cacheService } from './services/CacheService';

(async () => {
  await cacheService.init();

  app.listen(PORT, () => {
    logger.info(`${APP_NAME} v${VERSION} running on http://localhost:${PORT}`);
  });
})();
