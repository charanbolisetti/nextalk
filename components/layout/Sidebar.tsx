'use client';
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/authStore';
import { useChatStore } from '@/store/chatStore';
import RoomList from '@/components/chat/RoomList';
import CreateRoomModal from '@/components/chat/CreateRoomModal';
import api from '@/lib/api';

export default function Sidebar() {
  const { user, logout } = useAuthStore();
  const { addRoom, setActiveRoom, setMessages, activeRoom, removeRoom, messages, drafts } = useChatStore();
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userResults, setUserResults] = useState<any[]>([]);
  const [lightTheme, setLightTheme] = useState(false);
  const [notifications, setNotifications] = useState(false);

  useEffect(() => {
    const isLight = localStorage.getItem('nextalk-theme') === 'light';
    setLightTheme(isLight);
    document.documentElement.classList.toggle('theme-light', isLight);
    setNotifications(typeof Notification !== 'undefined' && Notification.permission === 'granted');
  }, []);

  const toggleTheme = () => {
    const next = !lightTheme;
    setLightTheme(next);
    document.documentElement.classList.toggle('theme-light', next);
    localStorage.setItem('nextalk-theme', next ? 'light' : 'dark');
  };

  const handleUserSearch = async () => {
    const query = userSearch.trim();
    if (!query) {
      setUserResults([]);
      return;
    }

    try {
      const { data } = await api.get('/users/search', { params: { q: query } });
      setUserResults(data);
    } catch (err) {
      console.error('Failed to search users', err);
    }
  };

  const handleOpenDirectChat = async (otherUser: any) => {
    try {
      const sameRoom = useChatStore.getState().rooms.find((room: any) => {
        if (room.type !== 'direct') return false;
        return room.members?.some((member: any) => {
          const memberId = member?._id || member;
          return memberId?.toString() === otherUser._id?.toString();
        });
      });

      if (sameRoom) {
        setActiveRoom(sameRoom);
        const { data: roomMessages } = await api.get(`/rooms/${sameRoom._id}/messages`);
        setMessages(sameRoom._id, roomMessages);
        setUserResults([]);
        setUserSearch('');
        return;
      }

      if (activeRoom && activeRoom.type === 'direct' && (!messages[activeRoom._id] || messages[activeRoom._id].length === 0) && !(drafts[activeRoom._id] || '').trim()) {
        await api.delete(`/rooms/${activeRoom._id}`);
        removeRoom(activeRoom._id);
      }

      const { data } = await api.post('/rooms/direct', { userId: otherUser._id });
      addRoom(data);
      setActiveRoom(data);
      const { data: roomMessages } = await api.get(`/rooms/${data._id}/messages`);
      setMessages(data._id, roomMessages);
      setUserResults([]);
      setUserSearch('');
    } catch (err) {
      console.error('Failed to open direct chat', err);
    }
  };

  return (
    <aside className="w-72 flex flex-col bg-dark-800 border-r border-dark-600 h-full shrink-0">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-dark-600">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
            <span className="text-sm font-bold text-white">N</span>
          </div>
          <span className="text-white font-semibold text-lg">NexTalk</span>
        </div>
        <div className="flex items-center gap-1">
        <button onClick={toggleTheme} className="w-8 h-8 rounded-lg text-gray-300 hover:bg-dark-600" title="Toggle theme" aria-label="Toggle theme">{lightTheme ? '☀' : '☾'}</button>
        <button onClick={async () => { if (typeof Notification !== 'undefined') setNotifications((await Notification.requestPermission()) === 'granted'); }} className="w-8 h-8 rounded-lg text-gray-300 hover:bg-dark-600" title="Enable notifications" aria-label="Enable notifications">{notifications ? '🔔' : '🔕'}</button>
        <button
          onClick={() => setShowCreate(true)}
          className="w-8 h-8 bg-primary-600 hover:bg-primary-700 rounded-lg flex items-center justify-center transition-colors"
          aria-label="Create new room"
          title="Create room"
        >
          <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
        </button>
        </div>
      </div>

      {/* Search rooms */}
      <div className="px-4 py-3">
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="search"
            placeholder="Search rooms..."
            className="w-full bg-dark-700 text-white placeholder-gray-500 rounded-lg pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 border border-dark-600"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search rooms"
          />
        </div>
      </div>

      {/* Search users and direct messages */}
      <div className="px-4 pb-3 border-b border-dark-600">
        <div className="flex gap-2">
          <input
            type="text"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleUserSearch();
            }}
            placeholder="Search users"
            className="flex-1 bg-dark-700 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 border border-dark-600"
          />
          <button
            onClick={handleUserSearch}
            className="bg-primary-600 hover:bg-primary-700 text-white px-3 py-2 rounded-lg text-xs font-medium"
            type="button"
          >
            DM
          </button>
        </div>

        {userResults.length > 0 && (
          <div className="mt-2 space-y-2">
            {userResults.map((item) => (
              <button
                key={item._id}
                type="button"
                onClick={() => handleOpenDirectChat(item)}
                className="w-full flex items-center justify-between rounded-lg border border-dark-600 bg-dark-700 px-3 py-2 text-left hover:border-primary-500 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={item.avatar || `https://api.dicebear.com/8.x/avataaars/svg?seed=${item.username}`}
                    alt={item.username}
                    className="w-8 h-8 rounded-full object-cover"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{item.username}</p>
                    <p className="text-xs text-gray-500">{item.isOnline ? 'Online' : 'Offline'}</p>
                  </div>
                </div>
                <span className="text-xs text-primary-400">Chat</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Room list */}
      <div className="flex-1 overflow-y-auto">
        <RoomList searchQuery={search} />
      </div>

      {/* User footer */}
      <div className="px-4 py-3 border-t border-dark-600">
        <div className="flex items-center gap-3">
          <div className="relative">
            <img
              src={user?.avatar || `https://api.dicebear.com/8.x/avataaars/svg?seed=${user?.username}`}
              alt={user?.username}
              className="w-9 h-9 rounded-full object-cover bg-dark-600"
            />
            <span className="absolute -bottom-0.5 -right-0.5 online-dot" aria-label="Online" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-white truncate">{user?.username}</p>
            <p className="text-xs text-green-400">Online</p>
          </div>
          <button
            onClick={logout}
            className="text-gray-500 hover:text-red-400 transition-colors p-1"
            aria-label="Sign out"
            title="Sign out"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>
      </div>

      {showCreate && <CreateRoomModal onClose={() => setShowCreate(false)} />}
    </aside>
  );
}
