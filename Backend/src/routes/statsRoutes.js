const express = require('express');
const controller = require('../controllers/statsController');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errors');

const router = express.Router();
router.use(requireAuth);
router.get('/dashboard', asyncHandler(controller.dashboard));
router.get('/tasks', asyncHandler(controller.tasks));
router.get('/projects', asyncHandler(controller.projects));
module.exports = router;
