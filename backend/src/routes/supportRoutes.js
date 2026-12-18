const router = require('express').Router();
const { body, query, param } = require('express-validator');
const { rateLimit } = require('express-rate-limit');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const { validate } = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginated } = require('../utils/paginate');
const Ticket = require('../models/SupportTicket');

router.use(protect);
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const textField = (key, limit) => body(key).isString().bail().trim()
  .isLength({ min: 1, max: limit }).withMessage('Enter a ' + key + ' of up to ' + limit + ' characters.');

router.post('/', authorize('patient', 'doctor'), rateLimit({
  windowMs: 15 * 60000, limit: 10, keyGenerator: req => String(req.user._id),
  message: { success: false, message: 'Too many requests. Try again in 15 minutes.' },
}), body('topic').isString().isIn(Ticket.schema.path('topic').enumValues),
textField('subject', 100), textField('message', 1500), validate, asyncHandler(async (req, res) => {
  const { topic, subject, message } = req.body;
  const ticket = await Ticket.create({ owner: req.user._id, topic, subject, message });
  res.status(201).json({ success: true, data: ticket });
}));

router.get('/', query('status').optional().isString().isIn(['open', 'resolved']), validate,
  asyncHandler(async (req, res) => {
    const admin = req.user.role === 'admin';
    const filter = admin ? {} : { owner: req.user._id };
    if (req.query.status) filter.status = req.query.status;
    const pagination = parsePagination(req.query, { defaultLimit: 5, maxLimit: 20 });
    const list = Ticket.find(filter).select('topic subject message status reply createdAt updatedAt')
      .sort({ updatedAt: -1, _id: -1 }).skip(pagination.skip).limit(pagination.limit);
    if (admin) list.populate('owner', 'fullName role');
    const [items, count] = await Promise.all([list.lean(), Ticket.countDocuments(filter)]);
    res.json(paginated(items, count, pagination));
  }));

router.patch('/:id', authorize('admin'), param('id').isMongoId(), textField('reply', 1500), validate,
  asyncHandler(async (req, res) => {
    const ticket = await Ticket.findOneAndUpdate({ _id: req.params.id, status: 'open' }, {
      $set: { status: 'resolved', reply: req.body.reply, answeredBy: req.user._id },
    }, { new: true, runValidators: true });
    if (!ticket) return res.status(409).json({ success: false, message: 'Request no longer open. Refresh the inbox.' });
    res.json({ success: true, data: ticket });
  }));

module.exports = router;
