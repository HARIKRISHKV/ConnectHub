import { useCallback, useEffect, useState } from 'react';
import { UserPlus, Check, Compass } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PostComposer } from './PostComposer';
import { PostCard } from './PostCard';
import { Avatar } from './Avatar';
import type { AuthUser, PostItem, UserSummary } from '../types';

interface FeedViewProps {
  currentUser: AuthUser;
  mode: 'feed' | 'bookmarks';
  latestCreatedPost?: PostItem | null;
  onSelectProfile: (username: string) => void;
  onNavigateExplore: () => void;
  onlineUserIds: string[];
}

export function FeedView({
  currentUser,
  mode,
  latestCreatedPost,
  onSelectProfile,
  onNavigateExplore,
  onlineUserIds,
}: FeedViewProps) {
  const [filter, setFilter] = useState<'for-you' | 'following'>('for-you');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [newlyCreatedIds, setNewlyCreatedIds] = useState<Set<string>>(() => new Set());
  const [suggested, setSuggested] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const effectiveFilter = mode === 'bookmarks' ? 'bookmarked' : filter;
      const res = await apiRequest<{ posts: PostItem[] }>(
        `/api/posts/feed?filter=${effectiveFilter}`
      );
      setPosts(res.posts);
    } catch {
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [filter, mode]);

  const loadSuggested = useCallback(async () => {
    try {
      const res = await apiRequest<{ users: UserSummary[] }>('/api/users/suggested');
      setSuggested(res.users);
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  useEffect(() => {
    if (mode === 'feed') {
      loadSuggested();
    }
  }, [mode, loadSuggested]);

  useEffect(() => {
    if (!latestCreatedPost || mode !== 'feed') return;
    setNewlyCreatedIds((prev) => {
      const next = new Set(prev);
      next.add(latestCreatedPost.id);
      return next;
    });
    setPosts((prev) =>
      prev.some((p) => p.id === latestCreatedPost.id) ? prev : [latestCreatedPost, ...prev]
    );
  }, [latestCreatedPost, mode]);

  async function handleToggleFollowSuggested(targetId: string) {
    try {
      const res = await apiRequest<{ isFollowing: boolean }>(
        `/api/users/${targetId}/follow`,
        { method: 'POST' }
      );
      setSuggested((prev) =>
        prev.map((u) => (u.id === targetId ? { ...u, isFollowing: res.isFollowing } : u))
      );
    } catch {
      // Ignore
    }
  }

  function handlePostCreatedLocally(newPost: PostItem) {
    setNewlyCreatedIds((prev) => {
      const next = new Set(prev);
      next.add(newPost.id);
      return next;
    });
    setPosts((prev) => (prev.some((p) => p.id === newPost.id) ? prev : [newPost, ...prev]));
  }

  function handlePostUpdated(updated: PostItem) {
    setPosts((prev) => {
      if (mode === 'bookmarks' && !updated.isBookmarked) {
        return prev.filter((p) => p.id !== updated.id);
      }
      return prev.map((p) => (p.id === updated.id ? updated : p));
    });
  }

  function handlePostDeleted(postId: string) {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Main Feed Column */}
      <div className="xl:col-span-8 space-y-5">
        {mode === 'feed' ? (
          <>
            <div className="flex items-center justify-between gap-4">
              <h1 className="font-display text-xl font-bold text-slate-900">Home Feed</h1>
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setFilter('for-you')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    filter === 'for-you'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Community
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('following')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    filter === 'following'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Following
                </button>
              </div>
            </div>

            <PostComposer
              currentUser={currentUser}
              onPostCreated={handlePostCreatedLocally}
            />
          </>
        ) : (
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900">Saved Bookmarks</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Posts you have bookmarked for quick reference.
            </p>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 animate-pulse"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-slate-200" />
                  <div className="space-y-2 flex-1">
                    <div className="h-3.5 bg-slate-200 rounded w-36" />
                    <div className="h-3 bg-slate-100 rounded w-48" />
                  </div>
                </div>
                <div className="h-4 bg-slate-100 rounded w-full" />
                <div className="h-4 bg-slate-100 rounded w-3/4" />
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
            <p className="font-display font-semibold text-base text-slate-900">
              {mode === 'bookmarks'
                ? 'No bookmarked posts yet'
                : 'No posts in this feed yet'}
            </p>
            <p className="text-sm text-slate-500 max-w-sm mx-auto">
              {mode === 'bookmarks'
                ? 'Save posts from your feed or Explore to revisit study notes, links, and project updates anytime.'
                : 'Follow peers in Explore or publish your first post above to start building your timeline.'}
            </p>
            <button
              type="button"
              onClick={onNavigateExplore}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              <span>Discover People & Posts</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUser={currentUser}
                isNew={newlyCreatedIds.has(post.id)}
                onSelectProfile={onSelectProfile}
                onPostUpdated={handlePostUpdated}
                onPostDeleted={handlePostDeleted}
              />
            ))}
          </div>
        )}
      </div>

      {/* Right Contextual Rail */}
      <aside className="hidden xl:block xl:col-span-4 space-y-5 sticky top-20">
        {/* Profile Quick Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectProfile(currentUser.username)}
              className="cursor-pointer shrink-0"
            >
              <Avatar src={currentUser.avatarUrl} name={currentUser.fullName} size="md" isOnline />
            </button>
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => onSelectProfile(currentUser.username)}
                className="font-display font-semibold text-sm text-slate-900 hover:underline truncate block cursor-pointer"
              >
                {currentUser.fullName}
              </button>
              <p className="text-xs text-slate-500 truncate">@{currentUser.username}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 divide-x divide-slate-100 text-center pt-2 border-t border-slate-100 tabular-nums">
            <div>
              <p className="font-display font-bold text-sm text-slate-900">
                {currentUser.postsCount}
              </p>
              <p className="text-[11px] text-slate-500">Posts</p>
            </div>
            <div>
              <p className="font-display font-bold text-sm text-slate-900">
                {currentUser.followersCount}
              </p>
              <p className="text-[11px] text-slate-500">Followers</p>
            </div>
            <div>
              <p className="font-display font-bold text-sm text-slate-900">
                {currentUser.followingCount}
              </p>
              <p className="text-[11px] text-slate-500">Following</p>
            </div>
          </div>
        </div>

        {/* Suggested People */}
        {suggested.length > 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-sm text-slate-900">
                Suggested Connections
              </h2>
              <button
                type="button"
                onClick={onNavigateExplore}
                className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
              >
                See all
              </button>
            </div>
            <ul className="space-y-3.5">
              {suggested.map((person) => {
                const online = person.isOnline || onlineUserIds.includes(person.id);
                return (
                  <li key={person.id} className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectProfile(person.username)}
                        className="shrink-0 cursor-pointer"
                      >
                        <Avatar
                          src={person.avatarUrl}
                          name={person.fullName}
                          size="sm"
                          isOnline={online}
                        />
                      </button>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectProfile(person.username)}
                          className="text-xs font-semibold text-slate-900 hover:underline truncate block cursor-pointer"
                        >
                          {person.fullName}
                        </button>
                        <p className="text-[11px] text-slate-500 truncate">
                          {person.headline || `@${person.username}`}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleFollowSuggested(person.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
