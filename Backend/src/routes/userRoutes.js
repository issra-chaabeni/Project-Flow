const express = require('express');
const { body, param, query } = require('express-validator');
const controller = require('../controllers/userController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/errors');

const router = express.Router();
const roles = ['admin', 'project_manager', 'employee'];
const userBody = [
  body('full_name').optional().trim().isLength({ min: 1, max: 120 }),
  body('email').optional().trim().isEmail().normalizeEmail(),
  body('password').optional().isString().isLength({ min: 10, max: 128 }),
  body('role').optional().isIn(roles),
  body().custom((value) => Object.keys(value || {}).some((key) => ['full_name', 'email', 'password', 'role'].includes(key)) || 'Au moins un champ modifiable est requis.')
];

router.use(requireAuth);
router.get('/', query('role').optional().isIn(roles), validate, asyncHandler(controller.list));
router.get('/:id', param('id').isUUID(), validate, asyncHandler(controller.get));
router.post('/', [
  body('full_name').trim().isLength({ min: 1, max: 120 }),
  body('email').trim().isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 10, max: 128 }),
  body('role').optional().isIn(roles)
], validate, asyncHandler(controller.create));
router.put('/:id', param('id').isUUID(), userBody, validate, asyncHandler(controller.update));
router.delete('/:id', param('id').isUUID(), validate, asyncHandler(controller.remove));

module.exports = router;
