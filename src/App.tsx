import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  Home,
  Compass,
  MessageSquare,
  Bell,
  Bookmark,
  User,
  Settings,
  ShieldCheck,
  Search,
  LogOut,
  Plus,
  X,
  ChevronDown,
} from 'lucide-react';
import { apiRequest, setAuthToken } from './lib/api';
import { AuthScreen } from './components/AuthScreen';
import { FeedView } from './components/FeedView';
import { ExploreView } from './components/ExploreView';
import { ProfileView } from './components/ProfileView';
import { MessagesView } from './components/MessagesView';
import { NotificationsView } from './components/NotificationsView';
import { SettingsView } from './components/SettingsView';
import { AdminView } from './components/AdminView';
import { PostComposer } from './components/PostComposer';
import { Avatar } from './components/Avatar';
import { AnimatedModal } from './components/AnimatedModal';
import { AnimatedDropdown } from './components/AnimatedDropdown';
import type { AppView, AuthUser, NotificationItem, PostItem } from './types';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [view, setView] = useState<AppView>('feed');
  const [profileUsername, setProfileUsername] = useState<string>('');
  const [messagePartnerId, setMessagePartnerId] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [exploreQuery, setExploreQuery] = useState('');

  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [notifRefreshSignal, setNotifRefreshSignal] = useState(0);
  const [latestCreatedPost, setLatestCreatedPost] = useState<PostItem | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [composerModalOpen, setComposerModalOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [toastMounted, setToastMounted] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const [socketState, setSocketState] = useState<Socket | null>(null);

  const refreshUnreadCounts = useCallback(async () => {
    try {
      const [notifs, convs] = await Promise.all([
        apiRequest<{ unreadCount: number }>('/api/notifications'),
        apiRequest<{ totalUnread: number }>('/api/messages/conversations'),
      ]);
      setUnreadNotifications(notifs.unreadCount);
      setUnreadMessages(convs.totalUnread);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const refreshCurrentUser = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/auth/me');
      setCurrentUser(res.user);
    } catch {
      // Ignore
    }
  }, []);

  // Animate toast entrance and exit cleanly
  useEffect(() => {
    if (liveToast) {
      setToastMounted(true);
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => setToastVisible(true));
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setToastVisible(false);
      const timer = window.setTimeout(() => setToastMounted(false), 200);
      return () => window.clearTimeout(timer);
    }
  }, [liveToast]);

  const showToast = useCallback((text: string) => {
    setLiveToast(text);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setLiveToast(null), 4000);
  }, []);

  // Connect Socket.IO whenever authenticated with an in-memory JWT
  useEffect(() => {
    if (!token || !currentUser) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setSocketState(null);
      }
      return;
    }

    refreshUnreadCounts();

    const socket = io({
      path: '/socket.io',
      auth: { token },
      reconnection: true,
    });

    socket.on('presence:update', (payload: { onlineUserIds: string[] }) => {
      if (Array.isArray(payload?.onlineUserIds)) {
        setOnlineUserIds(payload.onlineUserIds);
      }
    });

    socket.on('notification:new', (notif: NotificationItem) => {
      setUnreadNotifications((prev) => prev + 1);
      setNotifRefreshSignal((prev) => prev + 1);
      showToast(`${notif.actor.fullName} ${notif.message}`);
    });

    socket.on('message:new', () => {
      refreshUnreadCounts();
    });

    socketRef.current = socket;
    setSocketState(socket);

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocketState(null);
    };
  }, [token, currentUser?.id, refreshUnreadCounts, showToast]);

  function handleAuthenticated(nextToken: string, user: AuthUser) {
    setAuthToken(nextToken);
    setToken(nextToken);
    setCurrentUser(user);
    setProfileUsername(user.username);
    setView('feed');
  }

  function handleLogout() {
    setAccountMenuOpen(false);
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setAuthToken(null);
    setToken(null);
    setCurrentUser(null);
    setSocketState(null);
    setUnreadNotifications(0);
    setUnreadMessages(0);
    setOnlineUserIds([]);
    setLatestCreatedPost(null);
    setView('feed');
  }

  function openProfile(username: string) {
    setProfileUsername(username);
    setView('profile');
  }

  function openMessageWith(userId: string) {
    setMessagePartnerId(userId);
    setView('messages');
  }

  function handleGlobalSearchSubmit(e: FormEvent) {
    e.preventDefault();
    setExploreQuery(globalSearch);
    setView('explore');
  }

  if (!token || !currentUser) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const navItems: Array<{
    id: AppView;
    label: string;
    icon: typeof Home;
    count?: number;
  }> = [
    { id: 'feed', label: 'Home Feed', icon: Home },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'messages', label: 'Messages', icon: MessageSquare, count: unreadMessages },
    { id: 'notifications', label: 'Notifications', icon: Bell, count: unreadNotifications },
    { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'settings', label: 'Settings', icon: Settings },
    ...(currentUser.role === 'ADMIN'
      ? [{ id: 'admin' as AppView, label: 'Admin Panel', icon: ShieldCheck }]
      : []),
  ];

  const activeSectionLabel: Record<AppView, string> = {
    feed: 'Home Feed',
    explore: 'Explore',
    messages: 'Messages',
    notifications: 'Notifications',
    bookmarks: 'Bookmarks',
    profile: `@${profileUsername || currentUser.username}`,
    settings: 'Settings',
    admin: 'Admin Dashboard',
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex flex-col">
      {/* Top 3-zone header */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 h-16 px-4 lg:px-6 flex items-center justify-between gap-4 lg:gap-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setView('feed')}
            className="font-display font-bold text-lg tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ConnectHub
          </button>
          <span className="hidden sm:inline text-slate-300" aria-hidden="true">
            /
          </span>
          <span className="hidden sm:inline text-sm font-medium text-slate-600 truncate">
            {activeSectionLabel[view]}
          </span>
        </div>

        <form onSubmit={handleGlobalSearchSubmit} className="flex-1 max-w-md hidden md:block">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search people or posts..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600 transition-colors"
            />
          </div>
        </form>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Mobile Top Header: Alerts Bell & Chat Icon with live unread badges */}
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => setView('notifications')}
            className={`lg:hidden relative inline-flex items-center justify-center w-10 h-10 rounded-full transition-colors cursor-pointer ${
              view === 'notifications'
                ? 'text-blue-600 bg-blue-50'
                : 'text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            <Bell className="w-[20px] h-[20px]" strokeWidth={view === 'notifications' ? 2.25 : 1.9} />
            {unreadNotifications > 0 ? (
              <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-neutral-900 text-white text-[10px] font-semibold leading-none flex items-center justify-center tabular-nums">
                {unreadNotifications > 99 ? '99+' : unreadNotifications}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            aria-label="Messages"
            onClick={() => setView('messages')}
            className={`lg:hidden relative inline-flex items-center justify-center w-10 h-10 rounded-full transition-colors cursor-pointer ${
              view === 'messages'
                ? 'text-blue-600 bg-blue-50'
                : 'text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            <MessageSquare
              className="w-[20px] h-[20px]"
              strokeWidth={view === 'messages' ? 2.25 : 1.9}
            />
            {unreadMessages > 0 ? (
              <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-semibold leading-none flex items-center justify-center tabular-nums">
                {unreadMessages > 99 ? '99+' : unreadMessages}
              </span>
            ) : null}
          </button>

          {/* Desktop Primary Action (mobile uses prominent Create + in bottom bar) */}
          <button
            type="button"
            onClick={() => setComposerModalOpen(true)}
            className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Post</span>
          </button>

          {/* Animated Account Dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-label="Account menu"
              aria-expanded={accountMenuOpen}
              onClick={() => setAccountMenuOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 p-1 pr-2 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Avatar src={currentUser.avatarUrl} name={currentUser.fullName} size="xs" />
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-150 ${
                  accountMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatedDropdown
              open={accountMenuOpen}
              onClose={() => setAccountMenuOpen(false)}
              align="right"
              widthClass="w-56"
            >
              <div className="px-3.5 py-2.5 border-b border-slate-100">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {currentUser.fullName}
                </p>
                <p className="text-[11px] text-slate-500 truncate">@{currentUser.username}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  openProfile(currentUser.username);
                }}
                className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>View Profile</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  setView('bookmarks');
                }}
                className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5 text-slate-400" />
                <span>Saved Bookmarks</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  setView('settings');
                }}
                className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-slate-400" />
                <span>Account Settings</span>
              </button>
              {currentUser.role === 'ADMIN' ? (
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    setView('admin');
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                  <span>Admin Dashboard</span>
                </button>
              ) : null}
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                onClick={handleLogout}
                className="w-full px-3.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </AnimatedDropdown>
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-[1400px] w-full mx-auto flex">
        {/* Desktop Left Sidebar */}
        <aside className="hidden lg:flex flex-col justify-between w-60 shrink-0 border-r border-slate-200 bg-white sticky top-16 h-[calc(100vh-4rem)] p-4">
          <nav aria-label="Primary navigation" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                view === item.id &&
                (item.id !== 'profile' || profileUsername === currentUser.username);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'profile') {
                      openProfile(currentUser.username);
                    } else {
                      setView(item.id);
                    }
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count && item.count > 0 ? (
                    <span className="text-xs font-mono font-semibold text-blue-600 tabular-nums">
                      {item.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Bottom User Account Strip */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <button
              type="button"
              onClick={() => openProfile(currentUser.username)}
              className="w-full flex items-center gap-2.5 text-left p-1.5 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Avatar src={currentUser.avatarUrl} name={currentUser.fullName} size="sm" isOnline />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {currentUser.fullName}
                </p>
                <p className="text-[11px] text-slate-500 truncate">@{currentUser.username}</p>
              </div>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {view === 'feed' && (
            <FeedView
              currentUser={currentUser}
              mode="feed"
              latestCreatedPost={latestCreatedPost}
              onSelectProfile={openProfile}
              onNavigateExplore={() => setView('explore')}
              onlineUserIds={onlineUserIds}
            />
          )}

          {view === 'bookmarks' && (
            <FeedView
              currentUser={currentUser}
              mode="bookmarks"
              onSelectProfile={openProfile}
              onNavigateExplore={() => setView('explore')}
              onlineUserIds={onlineUserIds}
            />
          )}

          {view === 'explore' && (
            <ExploreView
              currentUser={currentUser}
              initialQuery={exploreQuery}
              onSelectProfile={openProfile}
              onStartMessage={openMessageWith}
              onlineUserIds={onlineUserIds}
            />
          )}

          {view === 'profile' && (
            <ProfileView
              username={profileUsername || currentUser.username}
              currentUser={currentUser}
              onUserUpdated={(updated) => {
                setCurrentUser(updated);
                setProfileUsername(updated.username);
              }}
              onSelectProfile={openProfile}
              onStartMessage={openMessageWith}
              onOpenSettings={() => setView('settings')}
              onOpenAdmin={() => setView('admin')}
              onlineUserIds={onlineUserIds}
            />
          )}

          {view === 'messages' && (
            <MessagesView
              currentUser={currentUser}
              socket={socketState}
              initialPartnerId={messagePartnerId}
              onlineUserIds={onlineUserIds}
              onUnreadChanged={refreshUnreadCounts}
              onSelectProfile={openProfile}
            />
          )}

          {view === 'notifications' && (
            <NotificationsView
              onUnreadChanged={refreshUnreadCounts}
              onSelectProfile={openProfile}
              onOpenMessage={openMessageWith}
              refreshSignal={notifRefreshSignal}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              currentUser={currentUser}
              onUserUpdated={(updated) => setCurrentUser(updated)}
              onAccountDeleted={handleLogout}
              onOpenProfile={() => openProfile(currentUser.username)}
            />
          )}

          {view === 'admin' && (
            <AdminView currentUser={currentUser} onSelectProfile={openProfile} />
          )}
        </main>
      </div>

      {/* Minimalist 4-Item Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-neutral-200 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 items-center h-16 max-w-md mx-auto px-2">
          {/* 1. Feed */}
          <button
            type="button"
            onClick={() => setView('feed')}
            aria-current={view === 'feed' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-xl transition-colors cursor-pointer ${
              view === 'feed'
                ? 'text-blue-600'
                : 'text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <Home className="w-[21px] h-[21px]" strokeWidth={view === 'feed' ? 2.25 : 1.85} />
            <span className="text-[11px] font-medium leading-none">Feed</span>
          </button>

          {/* 2. Explore */}
          <button
            type="button"
            onClick={() => setView('explore')}
            aria-current={view === 'explore' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-xl transition-colors cursor-pointer ${
              view === 'explore'
                ? 'text-blue-600'
                : 'text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <Compass className="w-[21px] h-[21px]" strokeWidth={view === 'explore' ? 2.25 : 1.85} />
            <span className="text-[11px] font-medium leading-none">Explore</span>
          </button>

          {/* 3. Create (+) — Prominent Central Action */}
          <button
            type="button"
            onClick={() => setComposerModalOpen(true)}
            aria-label="Create new post"
            className="flex flex-col items-center justify-center gap-1 min-h-[48px] group cursor-pointer"
          >
            <span className="w-11 h-9 rounded-xl bg-neutral-900 group-hover:bg-neutral-800 group-active:scale-95 text-white flex items-center justify-center shadow-xs transition-all duration-150">
              <Plus className="w-5 h-5" strokeWidth={2.3} />
            </span>
            <span className="text-[10px] font-semibold text-neutral-800 leading-none">
              Create
            </span>
          </button>

          {/* 4. Profile (includes Settings inside Profile section) */}
          <button
            type="button"
            onClick={() => openProfile(currentUser.username)}
            aria-current={view === 'profile' || view === 'settings' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-xl transition-colors cursor-pointer ${
              view === 'profile' || view === 'settings'
                ? 'text-blue-600'
                : 'text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <User
              className="w-[21px] h-[21px]"
              strokeWidth={view === 'profile' || view === 'settings' ? 2.25 : 1.85}
            />
            <span className="text-[11px] font-medium leading-none">Profile</span>
          </button>
        </div>
      </nav>

      {/* Animated Quick Post Modal */}
      <AnimatedModal
        open={composerModalOpen}
        onClose={() => setComposerModalOpen(false)}
        ariaLabel="Create new post"
        maxWidthClass="max-w-xl"
      >
        <div className="bg-white border border-slate-200 rounded-xl w-full p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-slate-900">Create Post</h2>
            <button
              type="button"
              onClick={() => setComposerModalOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <PostComposer
            currentUser={currentUser}
            onPostCreated={(newPost) => {
              setComposerModalOpen(false);
              setLatestCreatedPost(newPost);
              refreshCurrentUser();
              setView('feed');
            }}
          />
        </div>
      </AnimatedModal>

      {/* Animated Real-time Notification Toast */}
      {toastMounted ? (
        <div
          className={`fixed bottom-20 lg:bottom-6 right-5 z-40 max-w-sm bg-neutral-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-center justify-between gap-3 text-xs transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
            toastVisible
              ? 'opacity-100 translate-y-0 scale-100'
              : 'opacity-0 translate-y-2 scale-95 pointer-events-none'
          }`}
        >
          <span className="leading-snug">{liveToast}</span>
          <button
            type="button"
            onClick={() => setLiveToast(null)}
            className="text-neutral-400 hover:text-white shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
