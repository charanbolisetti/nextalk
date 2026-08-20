const jwt = require('jsonwebtoken');
const Message = require('../models/Message');
const User = require('../models/User');
const Room = require('../models/Room');

// Track online users: userId -> socketId
const onlineUsers = new Map();

module.exports = (io) => {
  // Middleware: authenticate socket connection
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) return next(new Error('Authentication error'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'nextalk_secret');
      socket.userId = decoded.id;
      socket.username = decoded.username;
      next();
    } catch {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.userId;
    console.log(`🟢 ${socket.username} connected [${socket.id}]`);

    // Mark user online
    onlineUsers.set(userId, socket.id);
    await User.findByIdAndUpdate(userId, { isOnline: true, lastSeen: new Date() });
    io.emit('user:online', { userId, isOnline: true });

    // Join user's rooms automatically
    const userRooms = await Room.find({ members: userId });
    userRooms.forEach(room => socket.join(room._id.toString()));

    // ── JOIN ROOM ──
    socket.on('room:join', async ({ roomId }) => {
      try {
        socket.join(roomId);
        const room = await Room.findById(roomId)
          .populate('members', 'username avatar isOnline lastSeen');
        socket.emit('room:joined', room);
      } catch (err) {
        socket.emit('error', { message: 'Could not join room' });
      }
    });

    // ── SEND MESSAGE ──
    socket.on('message:send', async ({ roomId, content, type = 'text', replyTo = null }) => {
      try {
        const room = await Room.findOne({ _id: roomId, members: userId });
        if (!room) return socket.emit('error', { message: 'You are not a member of this room' });
        const sender = await User.findById(userId).select('blockedUsers');
        const blockedByMember = room.members.some((member) => member.toString() !== userId && sender.blockedUsers.some((blocked) => blocked.toString() === member.toString()));
        if (blockedByMember) return socket.emit('error', { message: 'Unblock this user before messaging them.' });
        const message = await Message.create({
          room: roomId,
          sender: userId,
          content,
          type,
          replyTo,
          readBy: [userId],
        });

        await message.populate('sender replyTo', 'username avatar content type');
        await Room.findByIdAndUpdate(roomId, {
          lastMessage: message._id,
          updatedAt: new Date(),
        });

        io.to(roomId).emit('message:new', message);
      } catch (err) {
        socket.emit('error', { message: 'Could not send message' });
      }
    });

    socket.on('message:react', async ({ roomId, messageId, emoji }) => {
      try {
        if (!emoji || emoji.length > 12 || !await Room.exists({ _id: roomId, members: userId })) return;
        const message = await Message.findOne({ _id: messageId, room: roomId });
        if (!message) return;
        const reaction = message.reactions.find((item) => item.emoji === emoji);
        if (reaction) {
          const hasReacted = reaction.users.some((id) => id.toString() === userId);
          reaction.users = hasReacted ? reaction.users.filter((id) => id.toString() !== userId) : [...reaction.users, userId];
          if (reaction.users.length === 0) message.reactions = message.reactions.filter((item) => item.emoji !== emoji);
        } else message.reactions.push({ emoji, users: [userId] });
        await message.save();
        io.to(roomId).emit('message:reaction', { roomId, messageId, reactions: message.reactions });
      } catch { socket.emit('error', { message: 'Could not update reaction' }); }
    });

    socket.on('message:edit', async ({ roomId, messageId, content }) => {
      try {
        if (!content?.trim()) return;
        const message = await Message.findOneAndUpdate({ _id: messageId, room: roomId, sender: userId }, { content: content.trim(), editedAt: new Date() }, { new: true });
        if (message) io.to(roomId).emit('message:updated', { roomId, messageId, content: message.content, editedAt: message.editedAt });
      } catch { socket.emit('error', { message: 'Could not edit message' }); }
    });

    socket.on('message:delete', async ({ roomId, messageId }) => {
      try {
        const result = await Message.deleteOne({ _id: messageId, room: roomId, sender: userId });
        if (result.deletedCount) io.to(roomId).emit('message:deleted', { roomId, messageId });
      } catch { socket.emit('error', { message: 'Could not delete message' }); }
    });

    // ── TYPING INDICATORS ──
    socket.on('typing:start', ({ roomId }) => {
      socket.to(roomId).emit('typing:start', {
        userId,
        username: socket.username,
        roomId,
      });
    });

    socket.on('typing:stop', ({ roomId }) => {
      socket.to(roomId).emit('typing:stop', { userId, roomId });
    });

    // ── READ RECEIPTS ──
    socket.on('message:read', async ({ messageIds, roomId }) => {
      try {
        await Message.updateMany(
          { _id: { $in: messageIds }, readBy: { $ne: userId } },
          { $addToSet: { readBy: userId } }
        );
        io.to(roomId).emit('message:read', { messageIds, userId, roomId });
      } catch (err) {
        socket.emit('error', { message: 'Could not mark as read' });
      }
    });

    // ── WEBRTC VOICE-CALL SIGNALING ──
    // Audio never passes through this server. Socket.io only relays WebRTC's
    // setup messages between the two members of a direct-message room.
    const relayCallSignal = async (event, payload) => {
      try {
        const room = await Room.findOne({
          _id: payload.roomId,
          type: 'direct',
          members: userId,
        });
        if (!room || room.members.length !== 2) {
          return socket.emit('call:error', { message: 'Calls are available in direct messages only.' });
        }
        socket.to(payload.roomId).emit(event, {
          ...payload,
          caller: { userId, username: socket.username },
        });
      } catch {
        socket.emit('call:error', { message: 'Could not process the call signal.' });
      }
    };

    socket.on('call:offer', (payload) => relayCallSignal('call:offer', payload));
    socket.on('call:answer', (payload) => relayCallSignal('call:answer', payload));
    socket.on('call:ice-candidate', (payload) => relayCallSignal('call:ice-candidate', payload));
    socket.on('call:end', (payload) => relayCallSignal('call:end', payload));
    socket.on('call:reject', (payload) => relayCallSignal('call:reject', payload));

    // ── DISCONNECT ──
    socket.on('disconnect', async () => {
      console.log(`🔴 ${socket.username} disconnected`);
      onlineUsers.delete(userId);
      await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen: new Date() });
      io.emit('user:online', { userId, isOnline: false, lastSeen: new Date() });
    });
  });
};
