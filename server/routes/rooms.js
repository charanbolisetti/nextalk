const express = require('express');
const Room = require('../models/Room');
const Message = require('../models/Message');
const User = require('../models/User');
const auth = require('../middleware/auth');
const router = express.Router();

// GET /api/rooms — get all rooms for current user
router.get('/', auth, async (req, res) => {
  try {
    const rooms = await Room.find({ members: req.user._id })
      .populate('members', 'username avatar isOnline lastSeen')
      .populate({ path: 'lastMessage', populate: { path: 'sender', select: 'username' } })
      .sort({ updatedAt: -1 });
    res.json(rooms);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/rooms/public — discover public group rooms
router.get('/public', auth, async (req, res) => {
  try {
    const rooms = await Room.find({ type: 'group' })
      .populate('members', 'username avatar isOnline')
      .populate('createdBy', 'username')
      .sort({ updatedAt: -1 })
      .limit(20);
    res.json(rooms);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/rooms — create a new room
router.post('/', auth, async (req, res) => {
  try {
    const { name, description, type = 'group', memberIds = [] } = req.body;
    const members = [...new Set([req.user._id.toString(), ...memberIds])];
    const room = await Room.create({
      name, description, type, members,
      admins: [req.user._id],
      createdBy: req.user._id,
    });
    await room.populate('members', 'username avatar isOnline');
    res.status(201).json(room);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// POST /api/rooms/:id/join
router.post('/:id/join', auth, async (req, res) => {
  try {
    const room = await Room.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { members: req.user._id } },
      { new: true }
    ).populate('members', 'username avatar isOnline');
    if (!room) return res.status(404).json({ message: 'Room not found' });
    res.json(room);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/rooms/:id/messages
router.get('/:id/messages', auth, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 30;
    const skip = (page - 1) * limit;
    const messages = await Message.find({ room: req.params.id })
      .populate('sender', 'username avatar')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);
    res.json(messages.reverse());
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/rooms/direct
router.post('/direct', auth, async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ message: 'User is required' });

    if (userId.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot start a DM with yourself' });
    }

    const targetUser = await User.findById(userId).select('username avatar');
    if (!targetUser) return res.status(404).json({ message: 'User not found' });

    const existingDirectRoom = await Room.findOne({
      type: 'direct',
      members: { $all: [req.user._id, userId], $size: 2 },
    }).populate('members', 'username avatar isOnline lastSeen');

    if (existingDirectRoom) {
      return res.json(existingDirectRoom);
    }

    const directRoom = await Room.create({
      name: targetUser.username,
      description: `Direct messages with ${targetUser.username}`,
      type: 'direct',
      avatar: targetUser.avatar || '',
      members: [req.user._id, userId],
      admins: [req.user._id],
      createdBy: req.user._id,
    });

    await directRoom.populate('members', 'username avatar isOnline lastSeen');
    res.status(201).json(directRoom);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// DELETE /api/rooms/:id
router.delete('/:id', auth, async (req, res) => {
  try {
    const room = await Room.findById(req.params.id);
    if (!room) return res.status(404).json({ message: 'Room not found' });

    if (room.type !== 'direct') {
      return res.status(400).json({ message: 'Only direct rooms can be removed this way' });
    }

    const isMember = room.members.some((memberId) => memberId.toString() === req.user._id.toString());
    if (!isMember) {
      return res.status(403).json({ message: 'Not a member of this room' });
    }

    await Message.deleteMany({ room: room._id });
    await room.deleteOne();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
