import { Router } from 'express';
import { HomeController } from './home.controller.js';

const router = Router();

// Consultas.
router.get('/', HomeController.index);

export default router;
