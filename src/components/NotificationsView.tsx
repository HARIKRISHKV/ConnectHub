import { useCallback, useEffect, useState } from 'react';
import { Heart, MessageCircle, UserPlus, Mail, Share2, CheckCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import { Avatar } from './Avatar';
import type { NotificationItem } from '../types';

interface NotificationsViewProps {
  onUnreadChanged: () => void;
  onSelectProfile: (username: string) => void;
  onOpenMessage: (userId: string) => void;
  refreshSignal: number;
}

export function NotificationsView({
  onUnreadChanged,
  onSelectProfile,
  onOpenMessage,
  refreshSignal,
}: NotificationsViewProps) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(res.notifications);
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications, refreshSignal]);

  async function handleMarkAllRead() {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      onUnreadChanged();
    } catch {
      // Ignore
    }
  }

  async function handleOpenNotification(item: NotificationItem) {
    if (!item.isRead) {
      await apiRequest(`/api/notifications/${item.id}/read`, { method: 'PATCH' }).catch(() => {});
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      onUnreadChanged();
    }

    if (item.type === 'MESSAGE') {
      onOpenMessage(item.actor.id);
    } else {
      onSelectProfile(item.actor.username);
    }
  }

  function renderIcon(type: string) {
    switch (type) {
      case 'LIKE':
        return <Heart className="w-4 h-4 text-red-500" />;
      case 'COMMENT':
        return <MessageCircle className="w-4 h-4 text-blue-600" />;
      case 'FOLLOW':
        return <UserPlus className="w-4 h-4 text-emerald-600" />;
      case 'MESSAGE':
        return <Mail className="w-4 h-4 text-indigo-600" />;
      default:
        return <Share2 className="w-4 h-4 text-slate-500" />;
    }
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            {unreadCount > 0 ? `${unreadCount} unread updates` : 'All caught up'}
          </p>
        </div>
        {unreadCount > 0 ? (
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark all read</span>
          </button>
        ) : null}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-slate-400">Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <p className="font-display font-semibold text-slate-900">No notifications yet</p>
            <p className="text-sm text-slate-500">
              Likes, comments, new followers, and incoming messages will appear here in real time.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {notifications.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleOpenNotification(item)}
                  className={`w-full px-5 py-4 flex items-start gap-3.5 text-left transition-colors cursor-pointer ${
                    item.isRead ? 'bg-white hover:bg-slate-50' : 'bg-blue-50/45 hover:bg-blue-50/70'
                  }`}
                >
                  <Avatar src={item.actor.avatarUrl} name={item.actor.fullName} size="sm" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-800 leading-snug">
                      <span className="font-semibold text-slate-900">{item.actor.fullName}</span>{' '}
                      {item.message}
                    </p>
                    {item.post?.content ? (
                      <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                        “{item.post.content}”
                      </p>
                    ) : null}
                    <p className="text-xs text-slate-400 mt-1">
                      {formatRelativeTime(item.createdAt)}
                      {!item.isRead ? ' · Unread' : ''}
                    </p>
                  </div>
                  <div className="shrink-0 mt-0.5">{renderIcon(item.type)}</div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
