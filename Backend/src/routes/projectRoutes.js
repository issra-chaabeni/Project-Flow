const express = require('express');
const { body, param, query } = require('express-validator');
const controller = require('../controllers/projectController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/errors');

const router = express.Router();
const statuses = ['not_started', 'in_progress', 'completed', 'on_hold'];
const dateField = (field) => body(field).optional({ nullable: true })
  .isISO8601({ strict: true, strictSeparator: true }).matches(/^\d{4}-\d{2}-\d{2}$/);
const projectBody = [
  body('name').optional().trim().isLength({ min: 1, max: 160 }),
  body('description').optional({ nullable: true }).isString().isLength({ max: 10_000 }),
  dateField('start_date'), dateField('end_date'),
  body('status').optional().isIn(statuses), body('manager_id').optional({ nullable: true }).isUUID(),
  body().custom((value) => Object.keys(value || {}).some((key) => ['name', 'description', 'start_date', 'end_date', 'status', 'manager_id'].includes(key)) || 'Au moins un champ modifiable est requis.')
];

router.use(requireAuth);
router.get('/', [
  query('status').optional().isIn(statuses), query('manager_id').optional().isUUID(),
  query('start_from').optional().isISO8601({ strict: true }).matches(/^\d{4}-\d{2}-\d{2}$/),
  query('start_to').optional().isISO8601({ strict: true }).matches(/^\d{4}-\d{2}-\d{2}$/),
  query('search').optional().isString().isLength({ max: 160 })
], validate, asyncHandler(controller.list));
router.get('/:id/members', param('id').isUUID(), validate, asyncHandler(controller.members));
router.post('/:id/members', param('id').isUUID(), body('user_id').isUUID(), validate, asyncHandler(controller.addMember));
router.delete('/:id/members/:userId', [param('id').isUUID(), param('userId').isUUID()], validate, asyncHandler(controller.removeMember));
router.get('/:id', param('id').isUUID(), validate, asyncHandler(controller.get));
router.post('/', [
  body('name').trim().isLength({ min: 1, max: 160 }),
  body('description').optional({ nullable: true }).isString().isLength({ max: 10_000 }),
  dateField('start_date'), dateField('end_date'), body('status').optional().isIn(statuses),
  body('manager_id').optional({ nullable: true }).isUUID()
], validate, asyncHandler(controller.create));
router.put('/:id', param('id').isUUID(), projectBody, validate, asyncHandler(controller.update));
router.delete('/:id', param('id').isUUID(), validate, asyncHandler(controller.remove));

module.exports = router;
