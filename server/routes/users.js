const express = require('express');
const User = require('../models/User');
const auth = require('../middleware/auth');
const router = express.Router();

// GET /api/users/search?q=
router.get('/search', auth, async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.json([]);
    const users = await User.find({
      username: { $regex: q, $options: 'i' },
      _id: { $ne: req.user._id }
    }).select('username avatar isOnline lastSeen').limit(10);
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/users — get all users (for member list)
router.get('/', auth, async (req, res) => {
  try {
    const users = await User.find({ _id: { $ne: req.user._id } })
      .select('username avatar isOnline lastSeen')
      .limit(50);
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET/POST /api/users/blocks — manage a personal block list
router.get('/blocks', auth, async (req, res) => {
  const user = await User.findById(req.user._id).populate('blockedUsers', 'username avatar');
  res.json(user?.blockedUsers || []);
});

router.post('/:id/block', auth, async (req, res) => {
  if (req.params.id === req.user._id.toString()) return res.status(400).json({ message: 'You cannot block yourself' });
  const target = await User.findById(req.params.id);
  if (!target) return res.status(404).json({ message: 'User not found' });
  await User.findByIdAndUpdate(req.user._id, { $addToSet: { blockedUsers: target._id } });
  res.json({ success: true });
});

router.delete('/:id/block', auth, async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { $pull: { blockedUsers: req.params.id } });
  res.json({ success: true });
});

module.exports = router;
