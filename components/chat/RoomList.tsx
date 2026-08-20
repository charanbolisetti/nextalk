'use client';
import { useChatStore } from '@/store/chatStore';
import { useAuthStore } from '@/store/authStore';
import { formatDistanceToNow } from 'date-fns';
import api from '@/lib/api';
import clsx from 'clsx';

interface Props { searchQuery: string; }

export default function RoomList({ searchQuery }: Props) {
  const { rooms, activeRoom, setActiveRoom, setMessages, unreadCounts, markRoomRead, removeRoom } = useChatStore();
  const { user } = useAuthStore();

  const filtered = rooms.filter((r) =>
    r.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const directRooms = filtered.filter((room) => room.type === 'direct');
  const groupRooms = filtered.filter((room) => room.type !== 'direct');

  const cleanupEmptyDirectRoom = async (currentRoom: any, nextRoomId?: string) => {
    if (!currentRoom || currentRoom.type !== 'direct') return;
    const currentMessages = useChatStore.getState().messages[currentRoom._id] || [];
    if (currentMessages.length > 0) return;
    try {
      await api.delete(`/rooms/${currentRoom._id}`);
      removeRoom(currentRoom._id);
    } catch (err) {
      console.warn('Failed to delete empty direct room', err);
    }
  };

  const renderRoomButton = (room: any) => {
    const isActive = activeRoom?._id === room._id;
    const unread = unreadCounts[room._id] || 0;
    const onlineCount = room.members?.filter((m: any) => m.isOnline).length || 0;
    const lastMessageSender = room.lastMessage?.sender?.username || 'Someone';

    return (
      <button
        key={room._id}
        onClick={async () => {
          if (activeRoom && activeRoom._id !== room._id) {
            await cleanupEmptyDirectRoom(activeRoom);
          }
          setActiveRoom(room);
          markRoomRead(room._id);
          try {
            const { data } = await api.get(`/rooms/${room._id}/messages`);
            setMessages(room._id, data);
          } catch (err) {
            console.error('Failed to load messages', err);
          }
        }}
        className={clsx(
          'w-full flex items-center gap-3 px-4 py-3 hover:bg-dark-700 transition-colors text-left relative',
          isActive && 'bg-dark-700 border-r-2 border-primary-500'
        )}
        aria-label={`Open ${room.type === 'direct' ? 'direct message' : 'room'} ${room.name}`}
      >
        <div className="relative shrink-0">
          <img
            src={room.avatar}
            alt={room.name}
            className="w-10 h-10 rounded-xl object-cover bg-dark-600"
          />
          {room.type !== 'direct' && onlineCount > 0 && (
            <span className="absolute -bottom-0.5 -right-0.5 online-dot" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className={clsx('text-sm font-medium truncate', isActive ? 'text-white' : 'text-gray-200')}>
              {room.name}
            </span>
            {room.lastMessage && (
              <span className="text-xs text-gray-500 shrink-0 ml-1">
                {formatDistanceToNow(new Date(room.updatedAt), { addSuffix: false })}
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 truncate mt-0.5">
            {room.lastMessage
              ? `${lastMessageSender}: ${room.lastMessage.content}`
              : room.type === 'direct'
                ? 'New conversation'
                : `${room.members?.length || 0} members · ${onlineCount} online`}
          </p>
        </div>

        {unread > 0 && (
          <span className="min-w-5 h-5 px-1.5 rounded-full bg-primary-500 text-white text-[10px] flex items-center justify-center font-semibold">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
    );
  };

  const renderSection = (title: string, items: any[]) => {
    if (items.length === 0) return null;

    return (
      <div className="py-1">
        <p className="px-4 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
          {title} ({items.length})
        </p>
        <div className="space-y-0.5">{items.map(renderRoomButton)}</div>
      </div>
    );
  };

  if (filtered.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-40 text-center px-4">
        <p className="text-gray-500 text-sm">No rooms found</p>
        <p className="text-gray-600 text-xs mt-1">Create one or start a direct chat</p>
      </div>
    );
  }

  return (
    <div>
      {renderSection('Direct Messages', directRooms)}
      {renderSection('Rooms', groupRooms)}
    </div>
  );
}
