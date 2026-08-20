'use client';
import { useState } from 'react';
import { format } from 'date-fns';
import clsx from 'clsx';
import { getSocket } from '@/hooks/useSocket';

interface Props { message: any; isOwn: boolean; showAvatar: boolean; currentUserId: string; onReply: (message: any) => void; }

export default function MessageBubble({ message, isOwn, showAvatar, currentUserId, onReply }: Props) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(message.content);
  const readByOthers = message.readBy?.filter((id: string) => id !== currentUserId);
  const react = (emoji: string) => getSocket()?.emit('message:react', { roomId: message.room, messageId: message._id, emoji });
  const saveEdit = () => { if (editValue.trim()) getSocket()?.emit('message:edit', { roomId: message.room, messageId: message._id, content: editValue }); setEditing(false); };

  return (
    <div id={`message-${message._id}`} className={clsx('flex items-end gap-2 animate-fade-in', isOwn ? 'flex-row-reverse' : 'flex-row', showAvatar ? 'mt-3' : 'mt-0.5')}>
      <div className="w-7 shrink-0">{!isOwn && showAvatar && <img src={message.sender.avatar} alt={message.sender.username} className="w-7 h-7 rounded-full object-cover" />}</div>
      <div className={clsx('flex flex-col', isOwn ? 'items-end' : 'items-start')}>
        {!isOwn && showAvatar && <span className="text-xs text-gray-500 mb-1 ml-1">{message.sender.username}</span>}
        <div className={isOwn ? 'message-bubble-own' : 'message-bubble-other'}>
          {message.replyTo && <button onClick={() => document.getElementById(`message-${message.replyTo._id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })} className="mb-2 block max-w-full border-l-2 border-white/40 pl-2 text-left text-xs text-white/70"><b>{message.replyTo.sender?.username || 'Message'}</b>: {message.replyTo.content}</button>}
          {editing ? <input autoFocus value={editValue} onChange={(e) => setEditValue(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEditing(false); }} onBlur={saveEdit} className="w-full bg-transparent text-sm outline-none" /> : <p className="text-sm leading-relaxed break-words">{message.type === 'image' ? <img src={message.content} alt="Shared image" className="max-h-72 rounded-lg" /> : message.content}</p>}
        </div>
        <div className={clsx('mt-1 flex items-center gap-1', isOwn ? 'flex-row-reverse' : '')}>
          <button onClick={() => onReply(message)} className="rounded px-1 text-xs text-gray-500 hover:text-white" title="Reply">↩</button><button onClick={() => react('👍')} className="rounded px-1 text-xs hover:bg-dark-600" title="React">👍</button>
          {isOwn && <><button onClick={() => { setEditing(true); setEditValue(message.content); }} className="rounded px-1 text-xs text-gray-500 hover:text-white">Edit</button><button onClick={() => getSocket()?.emit('message:delete', { roomId: message.room, messageId: message._id })} className="rounded px-1 text-xs text-gray-500 hover:text-red-400">Delete</button></>}
        </div>
        {!!message.reactions?.length && <div className="mt-1 flex flex-wrap gap-1">{message.reactions.map((reaction: any) => <button key={reaction.emoji} onClick={() => react(reaction.emoji)} className="rounded-full bg-dark-700 px-2 py-0.5 text-xs hover:bg-dark-600">{reaction.emoji} {reaction.users.length}</button>)}</div>}
        <div className={clsx('flex items-center gap-1 mt-0.5', isOwn ? 'flex-row-reverse' : 'flex-row')}><span className="text-xs text-gray-600">{format(new Date(message.createdAt), 'HH:mm')}{message.editedAt ? ' · edited' : ''}</span>{isOwn && <span className={clsx('text-xs', readByOthers?.length ? 'text-primary-400' : 'text-gray-600')}>{readByOthers?.length ? '✓✓' : '✓'}</span>}</div>
      </div>
    </div>
  );
}
