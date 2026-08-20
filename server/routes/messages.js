const express = require('express');
const Message = require('../models/Message');
const auth = require('../middleware/auth');
const router = express.Router();

// Search only messages in rooms the current user belongs to. Keep this before
// the dynamic /:roomId route so "search" is not treated as a room id.
router.get('/search/all', auth, async (req, res) => {
  try {
    const query = (req.query.q || '').trim();
    if (!query) return res.json([]);
    const Room = require('../models/Room');
    const rooms = await Room.find({ members: req.user._id }).select('_id');
    const results = await Message.find({ room: { $in: rooms.map((room) => room._id) }, content: { $regex: query, $options: 'i' } })
      .populate('sender', 'username avatar').sort({ createdAt: -1 }).limit(30);
    res.json(results);
  } catch { res.status(500).json({ message: 'Could not search messages' }); }
});

// GET /api/messages/:roomId
router.get('/:roomId', auth, async (req, res) => {
  try {
    const { page = 1, limit = 30 } = req.query;
    const messages = await Message.find({ room: req.params.roomId })
      .populate('sender', 'username avatar')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));
    res.json(messages.reverse());
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});


module.exports = router;
