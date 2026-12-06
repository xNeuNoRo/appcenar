import { Router } from 'express';
import { UiController } from './ui.controller.js';

const router = Router();

// Referencias de diseño (development y QA).
router.get('/', UiController.index);
router.get('/components', UiController.components);
router.get('/:role', UiController.preview);

export default router;
