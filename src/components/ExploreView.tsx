import { useCallback, useEffect, useState } from 'react';
import { Search, UserPlus, Check, MessageSquare } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Avatar } from './Avatar';
import { PostCard } from './PostCard';
import type { AuthUser, PostItem, UserSummary } from '../types';

interface ExploreViewProps {
  currentUser: AuthUser;
  initialQuery: string;
  onSelectProfile: (username: string) => void;
  onStartMessage: (userId: string) => void;
  onlineUserIds: string[];
}

export function ExploreView({
  currentUser,
  initialQuery,
  onSelectProfile,
  onStartMessage,
  onlineUserIds,
}: ExploreViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [activeTab, setActiveTab] = useState<'posts' | 'people'>('posts');
  const [sort, setSort] = useState<'recent' | 'popular'>('recent');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const fetchExplore = useCallback(async () => {
    setLoading(true);
    try {
      const encoded = encodeURIComponent(query.trim());
      const [postsRes, usersRes] = await Promise.all([
        apiRequest<{ posts: PostItem[] }>(`/api/posts/explore?q=${encoded}&sort=${sort}`),
        apiRequest<{ users: UserSummary[] }>(`/api/users/search?q=${encoded}`),
      ]);
      setPosts(postsRes.posts);
      setUsers(usersRes.users.filter((u) => u.id !== currentUser.id));
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  }, [query, sort, currentUser.id]);

  useEffect(() => {
    const timer = setTimeout(fetchExplore, 180);
    return () => clearTimeout(timer);
  }, [fetchExplore]);

  async function handleFollowToggle(targetId: string) {
    try {
      const res = await apiRequest<{ isFollowing: boolean; followersCount: number }>(
        `/api/users/${targetId}/follow`,
        { method: 'POST' }
      );
      setUsers((prev) =>
        prev.map((u) =>
          u.id === targetId
            ? { ...u, isFollowing: res.isFollowing, followersCount: res.followersCount }
            : u
        )
      );
    } catch {
      // Ignore
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Search Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900">Explore ConnectHub</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Search community members and discover public discussions.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setActiveTab('posts')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'posts'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Public Posts ({posts.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('people')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'people'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              People ({users.length})
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people by name, username, bio, or filter posts..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
            />
          </div>
          {activeTab === 'posts' ? (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start">
              <button
                type="button"
                onClick={() => setSort('recent')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  sort === 'recent'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Most Recent
              </button>
              <button
                type="button"
                onClick={() => setSort('popular')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  sort === 'popular'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Top Liked
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* People Directory */}
      {activeTab === 'people' ? (
        loading ? (
          <p className="text-sm text-slate-500">Searching community members...</p>
        ) : users.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="font-display font-semibold text-slate-900">No matching users found</p>
            <p className="text-sm text-slate-500 mt-1">Try another name, username, or topic keyword.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {users.map((person) => {
              const online = person.isOnline || onlineUserIds.includes(person.id);
              return (
                <div
                  key={person.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5">
                    <button
                      type="button"
                      onClick={() => onSelectProfile(person.username)}
                      className="shrink-0 cursor-pointer"
                    >
                      <Avatar
                        src={person.avatarUrl}
                        name={person.fullName}
                        size="md"
                        isOnline={online}
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onSelectProfile(person.username)}
                        className="font-display font-semibold text-sm text-slate-900 hover:underline truncate block cursor-pointer"
                      >
                        {person.fullName}
                      </button>
                      <p className="text-xs text-slate-500">@{person.username}</p>
                      {person.headline ? (
                        <p className="text-xs text-slate-600 mt-1 line-clamp-1">{person.headline}</p>
                      ) : null}
                      {person.bio ? (
                        <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
                          {person.bio}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <span className="text-xs text-slate-500 tabular-nums">
                      {person.followersCount ?? 0} followers · {person.postsCount ?? 0} posts
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onStartMessage(person.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Message</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFollowToggle(person.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          person.isFollowing
                            ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            : 'bg-blue-600 text-white hover:bg-blue-700'
                        }`}
                      >
                        {person.isFollowing ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Following</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Follow</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* Public Posts Discovery */
        <div className="max-w-2xl space-y-4">
          {loading ? (
            <p className="text-sm text-slate-500">Loading public posts...</p>
          ) : posts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="font-display font-semibold text-slate-900">No posts match your search</p>
              <p className="text-sm text-slate-500 mt-1">Try clearing the filter to browse all public updates.</p>
            </div>
          ) : (
            posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUser={currentUser}
                onSelectProfile={onSelectProfile}
                onPostUpdated={(updated) =>
                  setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
                }
                onPostDeleted={(postId) =>
                  setPosts((prev) => prev.filter((p) => p.id !== postId))
                }
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}
