const express = require('express');
const { body, param, query } = require('express-validator');
const controller = require('../controllers/taskController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/errors');

const router = express.Router();
const statuses = ['not_started', 'in_progress', 'completed'];
const priorities = ['low', 'medium', 'high', 'urgent'];
const dateField = (field) => body(field).optional({ nullable: true })
  .isISO8601({ strict: true, strictSeparator: true }).matches(/^\d{4}-\d{2}-\d{2}$/);
const taskBody = [
  body('title').optional().trim().isLength({ min: 1, max: 200 }),
  body('description').optional({ nullable: true }).isString().isLength({ max: 10_000 }),
  body('assigned_to').optional({ nullable: true }).isUUID(),
  body('priority').optional().isIn(priorities), body('status').optional().isIn(statuses), dateField('due_date'),
  body().custom((value) => Object.keys(value || {}).some((key) => ['title', 'description', 'assigned_to', 'priority', 'status', 'due_date'].includes(key)) || 'Au moins un champ modifiable est requis.')
];

router.use(requireAuth);
router.get('/', [
  query('project_id').optional().isUUID(), query('assigned_to').optional().isUUID(),
  query('status').optional().isIn(statuses), query('priority').optional().isIn(priorities),
  query('due_from').optional().isISO8601({ strict: true }).matches(/^\d{4}-\d{2}-\d{2}$/),
  query('due_to').optional().isISO8601({ strict: true }).matches(/^\d{4}-\d{2}-\d{2}$/),
  query('search').optional().isString().isLength({ max: 200 })
], validate, asyncHandler(controller.list));
router.get('/:id', param('id').isUUID(), validate, asyncHandler(controller.get));
router.post('/', [
  body('title').trim().isLength({ min: 1, max: 200 }),
  body('description').optional({ nullable: true }).isString().isLength({ max: 10_000 }),
  body('project_id').isUUID(), body('assigned_to').optional({ nullable: true }).isUUID(),
  body('priority').optional().isIn(priorities), body('status').optional().isIn(statuses), dateField('due_date')
], validate, asyncHandler(controller.create));
router.patch('/:id/status', param('id').isUUID(), body('status').isIn(statuses), validate, asyncHandler(controller.updateStatus));
router.put('/:id', param('id').isUUID(), taskBody, validate, asyncHandler(controller.update));
router.delete('/:id', param('id').isUUID(), validate, asyncHandler(controller.remove));

module.exports = router;
