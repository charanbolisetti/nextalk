'use client';
import { useState, useRef, useCallback, useEffect } from 'react';
import { getSocket } from '@/hooks/useSocket';
import { useAuthStore } from '@/store/authStore';
import { useChatStore } from '@/store/chatStore';

interface Props { room: any; replyTo?: any; onCancelReply?: () => void; }

export default function MessageInput({ room, replyTo, onCancelReply }: Props) {
  const { user } = useAuthStore();
  const { addMessage, drafts, setDraft, clearDraft, messages } = useChatStore();
  const [sending, setSending] = useState(false);
  const typingTimeoutRef = useRef<NodeJS.Timeout>();
  const isTypingRef = useRef(false);

  const draftValue = drafts[room._id] ?? '';

  useEffect(() => {
    return () => {
      const currentDraft = useChatStore.getState().drafts[room._id] || '';
      const roomMessages = useChatStore.getState().messages[room._id] || [];
      const hasDraft = currentDraft.trim().length > 0;

      if (room.type === 'direct' && roomMessages.length === 0 && !hasDraft) {
        const token = useAuthStore.getState().token;
        fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api'}/rooms/${room._id}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }).catch(() => undefined).finally(() => {
          useChatStore.getState().removeRoom(room._id);
        });
      }
    };
  }, [room._id, room.type]);

  const handleTyping = useCallback(() => {
    const socket = getSocket();
    if (!socket) return;

    if (!isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit('typing:start', { roomId: room._id });
    }

    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      isTypingRef.current = false;
      socket.emit('typing:stop', { roomId: room._id });
    }, 2000);
  }, [room._id]);

  const handleSend = useCallback(async () => {
    const trimmed = draftValue.trim();
    if (!trimmed || sending || !user) return;

    const socket = getSocket();
    if (!socket) return;

    setSending(true);
    clearTimeout(typingTimeoutRef.current);
    if (isTypingRef.current) {
      isTypingRef.current = false;
      socket.emit('typing:stop', { roomId: room._id });
    }

    const optimisticMessage = {
      _id: `temp-${Date.now()}`,
      room: room._id,
      sender: { _id: user._id, username: user.username, avatar: user.avatar },
      content: trimmed,
      type: 'text',
      replyTo: replyTo ? { _id: replyTo._id, content: replyTo.content, sender: replyTo.sender } : undefined,
      readBy: [user._id],
      createdAt: new Date().toISOString(),
    };
    addMessage(room._id, optimisticMessage);
    clearDraft(room._id);

    socket.emit('message:send', { roomId: room._id, content: trimmed, replyTo: replyTo?._id });
    onCancelReply?.();
    setSending(false);
  }, [draftValue, room._id, sending, user, addMessage, clearDraft, replyTo, onCancelReply]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const shareImage = () => {
    const url = window.prompt('Paste a public image URL');
    if (!url || !user || !getSocket()) return;
    const optimisticMessage = { _id: `temp-${Date.now()}`, room: room._id, sender: { _id: user._id, username: user.username, avatar: user.avatar }, content: url, type: 'image', readBy: [user._id], createdAt: new Date().toISOString() };
    addMessage(room._id, optimisticMessage);
    getSocket()?.emit('message:send', { roomId: room._id, content: url, type: 'image' });
  };

  return (
    <div className="px-4 py-3 border-t border-dark-600 bg-dark-800">
      {replyTo && <div className="mb-2 flex items-center justify-between rounded-lg border-l-2 border-primary-500 bg-dark-700 px-3 py-2 text-xs text-gray-300"><span className="truncate">Replying to <b>{replyTo.sender.username}</b>: {replyTo.content}</span><button onClick={onCancelReply} className="ml-3 text-gray-400 hover:text-white" aria-label="Cancel reply">×</button></div>}
      <div className="flex items-end gap-3">
        <button onClick={shareImage} className="h-11 w-9 rounded-xl text-gray-400 hover:bg-dark-600 hover:text-white" aria-label="Share image by URL" title="Share image">▧</button>
        <div className="flex-1 relative">
          <textarea
            value={draftValue}
            onChange={(e) => {
              setDraft(room._id, e.target.value);
              handleTyping();
            }}
            onKeyDown={handleKeyDown}
            placeholder={`Message #${room.name}...`}
            rows={1}
            className="w-full bg-dark-700 border border-dark-600 text-white placeholder-gray-500 rounded-xl px-4 py-3 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none max-h-32 overflow-y-auto transition-all"
            style={{ minHeight: '44px' }}
            aria-label={`Message input for ${room.name}`}
          />
        </div>
        <button
          onClick={handleSend}
          disabled={!draftValue.trim() || sending}
          className="h-11 w-11 bg-primary-600 hover:bg-primary-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl flex items-center justify-center transition-all shrink-0"
          aria-label="Send message"
        >
          <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
          </svg>
        </button>
      </div>
      <p className="text-xs text-gray-600 mt-1.5 ml-1">
        Press <kbd className="px-1 py-0.5 bg-dark-600 rounded text-gray-500 text-xs">Enter</kbd> to send · <kbd className="px-1 py-0.5 bg-dark-600 rounded text-gray-500 text-xs">Shift+Enter</kbd> for new line
      </p>
    </div>
  );
}
