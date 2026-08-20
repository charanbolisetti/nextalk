'use client';
import api from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
interface Props { room: any; onStartCall?: (room: any, kind: 'voice' | 'video') => void; }

export default function RoomHeader({ room, onStartCall }: Props) {
  const onlineCount = room.members?.filter((m: any) => m.isOnline).length || 0;
  const { user } = useAuthStore();
  const otherMember = room.members?.find((member: any) => (member._id || member).toString() !== user?._id);

  return (
    <header className="flex items-center gap-3 px-5 py-3.5 border-b border-dark-600 bg-dark-800 shrink-0">
      <img src={room.avatar} alt={room.name} className="w-9 h-9 rounded-xl object-cover bg-dark-600" />
      <div className="flex-1 min-w-0">
        <h2 className="text-white font-semibold text-sm truncate"># {room.name}</h2>
        <p className="text-xs text-gray-500">
          {room.members?.length || 0} members
          {onlineCount > 0 && <span className="text-green-400 ml-1.5">· {onlineCount} online</span>}
        </p>
      </div>
      {room.description && (
        <p className="hidden md:block text-xs text-gray-500 max-w-xs truncate border-l border-dark-600 pl-4">
          {room.description}
        </p>
      )}
      {room.type === 'direct' && (
        <button onClick={() => onStartCall?.(room, 'voice')} className="rounded-lg p-2 text-gray-300 hover:bg-dark-600 hover:text-white" aria-label={`Start voice call with ${room.name}`} title="Start voice call">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h2.28a2 2 0 011.94 1.515l.57 2.05a2 2 0 01-.5 1.94L7.92 9.88a16.06 16.06 0 006.2 6.2l1.375-1.375a2 2 0 011.94-.5l2.05.57A2 2 0 0121 16.72V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
        </button>
      )}
      {room.type === 'direct' && otherMember && (
        <button onClick={async () => { if (confirm(`Block ${otherMember.username}?`)) await api.post(`/users/${otherMember._id}/block`); }} className="rounded-lg p-2 text-gray-500 hover:bg-dark-600 hover:text-red-400" aria-label={`Block ${otherMember.username}`} title="Block user">⋮</button>
      )}
      {room.type === 'direct' && (
        <button onClick={() => onStartCall?.(room, 'video')} className="rounded-lg p-2 text-gray-300 hover:bg-dark-600 hover:text-white" aria-label={`Start video call with ${room.name}`} title="Start video call">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 6h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2z" /></svg>
        </button>
      )}
    </header>
  );
}
