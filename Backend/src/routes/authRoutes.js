const express = require('express');
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const controller = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/errors');

const router = express.Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Trop de tentatives. Réessayez dans quelques minutes.' }
});

router.post('/register', [
  body('full_name').trim().isLength({ min: 1, max: 120 }),
  body('email').trim().isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 10, max: 128 })
], validate, asyncHandler(controller.register));
router.post('/login', loginLimiter, [
  body('email').trim().isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 1, max: 128 })
], validate, asyncHandler(controller.login));
router.post('/logout', requireAuth, asyncHandler(controller.logout));
router.get('/me', requireAuth, controller.me);

module.exports = router;
