import { create } from 'zustand';

interface Message {
  _id: string;
  room: string;
  sender: { _id: string; username: string; avatar: string };
  content: string;
  type: string;
  readBy: string[];
  createdAt: string;
  replyTo?: any;
  reactions?: { emoji: string; users: string[] }[];
  editedAt?: string;
}

interface Room {
  _id: string;
  name: string;
  description: string;
  type: 'group' | 'direct';
  avatar: string;
  members: any[];
  lastMessage?: Message;
  updatedAt: string;
}

interface TypingUser {
  userId: string;
  username: string;
}

interface ChatState {
  rooms: Room[];
  activeRoom: Room | null;
  messages: Record<string, Message[]>;
  typingUsers: Record<string, TypingUser[]>;
  onlineUsers: Record<string, boolean>;
  unreadCounts: Record<string, number>;
  drafts: Record<string, string>;
  setRooms: (rooms: Room[]) => void;
  setActiveRoom: (room: Room | null) => void;
  addMessage: (roomId: string, message: Message) => void;
  setMessages: (roomId: string, messages: Message[]) => void;
  setTyping: (roomId: string, user: TypingUser, isTyping: boolean) => void;
  setUserOnline: (userId: string, isOnline: boolean) => void;
  updateMessageReadBy: (roomId: string, messageIds: string[], userId: string) => void;
  addRoom: (room: Room) => void;
  removeRoom: (roomId: string) => void;
  markRoomRead: (roomId: string) => void;
  incrementUnread: (roomId: string) => void;
  setDraft: (roomId: string, value: string) => void;
  clearDraft: (roomId: string) => void;
  updateMessage: (roomId: string, messageId: string, changes: Partial<Message>) => void;
  deleteMessage: (roomId: string, messageId: string) => void;
}

export const useChatStore = create<ChatState>((set) => ({
  rooms: [],
  activeRoom: null,
  messages: {},
  typingUsers: {},
  onlineUsers: {},
  unreadCounts: {},
  drafts: {},

  setRooms: (rooms) => set({ rooms }),
  setActiveRoom: (room) => set((s) => ({
    activeRoom: room,
    unreadCounts: room ? { ...s.unreadCounts, [room._id]: 0 } : s.unreadCounts,
  })),
  addRoom: (room) => set((s) => {
    const exists = s.rooms.some((existing) => existing._id === room._id);
    if (exists) {
      return {
        rooms: s.rooms.map((existing) => existing._id === room._id ? room : existing),
      };
    }
    return { rooms: [room, ...s.rooms] };
  }),
  removeRoom: (roomId) =>
    set((s) => ({
      rooms: s.rooms.filter((room) => room._id !== roomId),
      messages: Object.fromEntries(Object.entries(s.messages).filter(([id]) => id !== roomId)),
      activeRoom: s.activeRoom?._id === roomId ? null : s.activeRoom,
      unreadCounts: Object.fromEntries(Object.entries(s.unreadCounts).filter(([id]) => id !== roomId)),
      drafts: Object.fromEntries(Object.entries(s.drafts).filter(([id]) => id !== roomId)),
    })),
  addMessage: (roomId, message) =>
    set((s) => {
      const roomAlreadyActive = s.activeRoom?._id === roomId;
      const currentUnread = s.unreadCounts[roomId] || 0;
      return {
        messages: {
          ...s.messages,
          [roomId]: [...(s.messages[roomId] || []), message],
        },
        unreadCounts: {
          ...s.unreadCounts,
          [roomId]: roomAlreadyActive ? 0 : currentUnread + 1,
        },
        rooms: s.rooms.map((r) =>
          r._id === roomId ? { ...r, lastMessage: message, updatedAt: message.createdAt } : r
        ).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
      };
    }),

  setMessages: (roomId, messages) =>
    set((s) => ({ messages: { ...s.messages, [roomId]: messages } })),

  setTyping: (roomId, user, isTyping) =>
    set((s) => {
      const current = s.typingUsers[roomId] || [];
      const filtered = current.filter((u) => u.userId !== user.userId);
      return {
        typingUsers: {
          ...s.typingUsers,
          [roomId]: isTyping ? [...filtered, user] : filtered,
        },
      };
    }),

  setUserOnline: (userId, isOnline) =>
    set((s) => ({ onlineUsers: { ...s.onlineUsers, [userId]: isOnline } })),

  updateMessageReadBy: (roomId, messageIds, userId) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [roomId]: (s.messages[roomId] || []).map((m) =>
          messageIds.includes(m._id) && !m.readBy.includes(userId)
            ? { ...m, readBy: [...m.readBy, userId] }
            : m
        ),
      },
    })),

  markRoomRead: (roomId) =>
    set((s) => ({
      unreadCounts: {
        ...s.unreadCounts,
        [roomId]: 0,
      },
    })),

  incrementUnread: (roomId) =>
    set((s) => ({
      unreadCounts: {
        ...s.unreadCounts,
        [roomId]: (s.unreadCounts[roomId] || 0) + 1,
      },
    })),

  setDraft: (roomId, value) =>
    set((s) => ({ drafts: { ...s.drafts, [roomId]: value } })),

  clearDraft: (roomId) =>
    set((s) => ({
      drafts: Object.fromEntries(Object.entries(s.drafts).filter(([id]) => id !== roomId)),
    })),
  updateMessage: (roomId, messageId, changes) => set((s) => ({
    messages: { ...s.messages, [roomId]: (s.messages[roomId] || []).map((message) => message._id === messageId ? { ...message, ...changes } : message) },
  })),
  deleteMessage: (roomId, messageId) => set((s) => ({
    messages: { ...s.messages, [roomId]: (s.messages[roomId] || []).filter((message) => message._id !== messageId) },
  })),
}));
