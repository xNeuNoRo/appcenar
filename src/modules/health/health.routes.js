import { Router } from 'express';
import { HealthController } from './health.controller.js';

/** @param {() => Promise<boolean>} isReady */
export function healthRoutes(isReady) {
  const router = Router();

  // Consultas operativas.
  router.get('/live', HealthController.live);
  router.get('/ready', HealthController.ready(isReady));

  return router;
}
