import { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, Users, FileText, Flag, Trash2, Search, Ban, CheckCircle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import { Avatar } from './Avatar';
import type { AdminStats, AuthUser } from '../types';

interface AdminViewProps {
  currentUser: AuthUser;
  onSelectProfile: (username: string) => void;
}

interface AdminUserRow {
  id: string;
  username: string;
  email: string;
  fullName: string;
  headline: string;
  avatarUrl: string;
  role: string;
  isSuspended: boolean;
  createdAt: string;
  _count: { posts: number; followers: number; reports: number };
}

interface AdminPostRow {
  id: string;
  content: string;
  imageUrl: string;
  visibility: string;
  createdAt: string;
  author: { id: string; username: string; fullName: string; avatarUrl: string };
  _count: { likes: number; comments: number; reports: number };
}

interface AdminReportRow {
  id: string;
  reason: string;
  details: string;
  status: string;
  createdAt: string;
  reporter: { id: string; username: string; fullName: string };
  post: {
    id: string;
    content: string;
    author: { id: string; username: string; fullName: string };
  };
}

export function AdminView({ currentUser, onSelectProfile }: AdminViewProps) {
  const [tab, setTab] = useState<'overview' | 'users' | 'posts' | 'reports'>('overview');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [posts, setPosts] = useState<AdminPostRow[]>([]);
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, usersRes, postsRes, reportsRes] = await Promise.all([
        apiRequest<{ stats: AdminStats }>('/api/admin/stats'),
        apiRequest<{ users: AdminUserRow[] }>(
          `/api/admin/users?q=${encodeURIComponent(userSearch.trim())}`
        ),
        apiRequest<{ posts: AdminPostRow[] }>('/api/admin/posts'),
        apiRequest<{ reports: AdminReportRow[] }>('/api/admin/reports'),
      ]);
      setStats(statsRes.stats);
      setUsers(usersRes.users);
      setPosts(postsRes.posts);
      setReports(reportsRes.reports);
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  }, [userSearch]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleToggleSuspend(user: AdminUserRow) {
    await apiRequest(`/api/admin/users/${user.id}`, {
      method: 'PATCH',
      body: { isSuspended: !user.isSuspended },
    });
    loadAll();
  }

  async function handleToggleRole(user: AdminUserRow) {
    const nextRole = user.role === 'ADMIN' ? 'USER' : 'ADMIN';
    await apiRequest(`/api/admin/users/${user.id}`, {
      method: 'PATCH',
      body: { role: nextRole },
    });
    loadAll();
  }

  async function handleDeleteUser(userId: string) {
    await apiRequest(`/api/admin/users/${userId}`, { method: 'DELETE' });
    loadAll();
  }

  async function handleDeletePost(postId: string) {
    await apiRequest(`/api/admin/posts/${postId}`, { method: 'DELETE' });
    loadAll();
  }

  async function handleResolveReport(
    reportId: string,
    status: 'REVIEWED' | 'DISMISSED' | 'ACTION_TAKEN',
    removePost = false
  ) {
    await apiRequest(`/api/admin/reports/${reportId}`, {
      method: 'PATCH',
      body: { status, removePost },
    });
    loadAll();
  }

  if (currentUser.role !== 'ADMIN') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
        <ShieldAlert className="w-6 h-6 text-slate-400 mx-auto" />
        <p className="font-display font-semibold text-slate-900">Administrator Access Required</p>
        <p className="text-sm text-slate-500">
          Your account does not have permission to view the Admin Dashboard.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">Admin Dashboard</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Monitor platform health, manage user accounts, and moderate reported content.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start overflow-x-auto">
          {(
            [
              ['overview', 'Overview'],
              ['users', `Users (${users.length})`],
              ['posts', `Posts (${posts.length})`],
              ['reports', `Reports (${stats?.pendingReports ?? 0})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Platform KPI Strip */}
      {stats ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Total Users</p>
            <p className="font-display text-2xl font-bold text-slate-900 mt-1">
              {stats.totalUsers}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {stats.activeUsers} active · {stats.suspendedUsers} suspended
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Published Posts</p>
            <p className="font-display text-2xl font-bold text-slate-900 mt-1">
              {stats.totalPosts}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {stats.totalLikes} likes · {stats.totalComments} comments
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Messages Exchanged</p>
            <p className="font-display text-2xl font-bold text-slate-900 mt-1">
              {stats.totalMessages}
            </p>
            <p className="text-xs text-slate-500 mt-1">Persisted in SQLite</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Pending Reports</p>
            <p
              className={`font-display text-2xl font-bold mt-1 ${
                stats.pendingReports > 0 ? 'text-amber-600' : 'text-slate-900'
              }`}
            >
              {stats.pendingReports}
            </p>
            <p className="text-xs text-slate-500 mt-1">{stats.totalReports} total reports</p>
          </div>
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-slate-400">Refreshing platform records...</p>
      ) : null}

      {/* Overview Tab */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flag className="w-4 h-4 text-slate-500" />
                <h2 className="font-display font-semibold text-sm text-slate-900">
                  Recent Reports Queue
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTab('reports')}
                className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
              >
                Open queue
              </button>
            </div>
            {reports.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No content reports submitted.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {reports.slice(0, 4).map((rep) => (
                  <li key={rep.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">{rep.reason}</span>
                      <span
                        className={
                          rep.status === 'PENDING'
                            ? 'text-amber-700 font-medium'
                            : 'text-slate-500'
                        }
                      >
                        {rep.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-1">
                      Post by @{rep.post.author.username}: “{rep.post.content}”
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-500" />
                <h2 className="font-display font-semibold text-sm text-slate-900">
                  Newest Accounts
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTab('users')}
                className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
              >
                Manage users
              </button>
            </div>
            <ul className="divide-y divide-slate-100">
              {users.slice(0, 5).map((u) => (
                <li key={u.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={u.avatarUrl} name={u.fullName} size="xs" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{u.fullName}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        @{u.username} · {u.role}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400 whitespace-nowrap">
                    {formatRelativeTime(u.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Users Management Table */}
      {tab === 'users' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="relative max-w-sm w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Filter users by name, username, or email..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Posts</th>
                  <th className="py-3 px-4 text-right">Followers</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onSelectProfile(u.username)}
                          className="flex items-center gap-2.5 text-left cursor-pointer"
                        >
                          <Avatar src={u.avatarUrl} name={u.fullName} size="xs" />
                          <div>
                            <p className="font-semibold text-slate-900 hover:underline">
                              {u.fullName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              @{u.username} · {u.email}
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-700">{u.role}</td>
                      <td className="py-3 px-4">
                        <span
                          className={
                            u.isSuspended
                              ? 'text-red-600 font-medium'
                              : 'text-emerald-700 font-medium'
                          }
                        >
                          {u.isSuspended ? 'Suspended' : 'Active'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {u._count.posts}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {u._count.followers}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isSelf ? (
                          <span className="text-slate-400">Current session</span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleRole(u)}
                              className="px-2.5 py-1 text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-md whitespace-nowrap cursor-pointer"
                            >
                              {u.role === 'ADMIN' ? 'Demote' : 'Make Admin'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleSuspend(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-md whitespace-nowrap cursor-pointer"
                            >
                              {u.isSuspended ? (
                                <>
                                  <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Restore</span>
                                </>
                              ) : (
                                <>
                                  <Ban className="w-3.5 h-3.5 text-amber-600" />
                                  <span>Suspend</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u.id)}
                              title="Delete user"
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Posts Management Table */}
      {tab === 'posts' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Author</th>
                  <th className="py-3 px-4">Content</th>
                  <th className="py-3 px-4 text-right">Likes</th>
                  <th className="py-3 px-4 text-right">Comments</th>
                  <th className="py-3 px-4 text-right">Reports</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {posts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectProfile(p.author.username)}
                        className="font-semibold text-slate-900 hover:underline cursor-pointer"
                      >
                        {p.author.fullName}
                      </button>
                      <p className="text-[11px] text-slate-400">
                        {formatRelativeTime(p.createdAt)}
                      </p>
                    </td>
                    <td className="py-3 px-4 max-w-md">
                      <p className="text-slate-700 line-clamp-2">{p.content || '(Image post)'}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {p._count.likes}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {p._count.comments}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {p._count.reports}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeletePost(p.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-red-600 border border-red-200 hover:bg-red-50 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Reports Queue */}
      {tab === 'reports' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {reports.length === 0 ? (
            <div className="p-10 text-center space-y-1">
              <FileText className="w-6 h-6 text-slate-300 mx-auto" />
              <p className="font-display font-semibold text-slate-900">Moderation queue is empty</p>
              <p className="text-sm text-slate-500">All reported content has been resolved.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {reports.map((rep) => (
                <li
                  key={rep.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900">{rep.reason}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          rep.status === 'PENDING'
                            ? 'text-amber-700 font-semibold'
                            : 'text-slate-500'
                        }
                      >
                        {rep.status}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-400">
                        Reported by @{rep.reporter.username} {formatRelativeTime(rep.createdAt)}
                      </span>
                    </div>
                    {rep.details ? (
                      <p className="text-xs text-slate-600">{rep.details}</p>
                    ) : null}
                    <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <strong>@{rep.post.author.username}:</strong> {rep.post.content}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleResolveReport(rep.id, 'DISMISSED', false)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveReport(rep.id, 'REVIEWED', false)}
                      className="px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-lg whitespace-nowrap cursor-pointer"
                    >
                      Mark Reviewed
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveReport(rep.id, 'ACTION_TAKEN', true)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap cursor-pointer"
                    >
                      Delete Post
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
