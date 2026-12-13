import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  MapPin,
  Link as LinkIcon,
  Calendar,
  Edit3,
  UserPlus,
  Check,
  MessageSquare,
  Camera,
  X,
  Lock,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest, uploadImageFile, ApiError } from '../lib/api';
import { isSafeMediaUrl } from '../lib/format';
import { Avatar } from './Avatar';
import { PostCard } from './PostCard';
import { PostComposer } from './PostComposer';
import { AnimatedModal } from './AnimatedModal';
import type { AuthUser, PostItem, UserProfile, UserSummary } from '../types';

interface ProfileViewProps {
  username: string;
  currentUser: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onSelectProfile: (username: string) => void;
  onStartMessage: (userId: string) => void;
  onOpenSettings?: () => void;
  onOpenAdmin?: () => void;
  onlineUserIds: string[];
}

export function ProfileView({
  username,
  currentUser,
  onUserUpdated,
  onSelectProfile,
  onStartMessage,
  onOpenSettings,
  onOpenAdmin,
  onlineUserIds,
}: ProfileViewProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [newlyCreatedIds, setNewlyCreatedIds] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Edit profile modal state
  const [editOpen, setEditOpen] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editHeadline, setEditHeadline] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editCoverUrl, setEditCoverUrl] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingField, setUploadingField] = useState<'avatar' | 'cover' | null>(null);
  const [editError, setEditError] = useState('');

  // Connections modal state
  const [connectionsModal, setConnectionsModal] = useState<'followers' | 'following' | null>(null);
  const [connectionsList, setConnectionsList] = useState<UserSummary[]>([]);
  const [loadingConnections, setLoadingConnections] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ profile: UserProfile; posts: PostItem[] }>(
        `/api/users/${encodeURIComponent(username)}`
      );
      setProfile(res.profile);
      setPosts(res.posts);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load profile.');
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  function openEditModal() {
    if (!profile) return;
    setEditFullName(profile.fullName);
    setEditHeadline(profile.headline);
    setEditBio(profile.bio);
    setEditLocation(profile.location);
    setEditWebsite(profile.website);
    setEditAvatarUrl(profile.avatarUrl);
    setEditCoverUrl(profile.coverUrl);
    setEditError('');
    setEditOpen(true);
  }

  async function handleUploadMedia(
    e: ChangeEvent<HTMLInputElement>,
    field: 'avatar' | 'cover'
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(field);
    setEditError('');
    try {
      const url = await uploadImageFile(file);
      if (field === 'avatar') setEditAvatarUrl(url);
      else setEditCoverUrl(url);
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Upload failed.');
    } finally {
      setUploadingField(null);
      e.target.value = '';
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSavingEdit(true);
    setEditError('');
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/users/me/profile', {
        method: 'PATCH',
        body: {
          fullName: editFullName,
          headline: editHeadline,
          bio: editBio,
          location: editLocation,
          website: editWebsite,
          avatarUrl: editAvatarUrl,
          coverUrl: editCoverUrl,
        },
      });
      onUserUpdated(res.user);
      setEditOpen(false);
      await loadProfile();
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Failed to update profile.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleFollow() {
    if (!profile) return;
    try {
      const res = await apiRequest<{ isFollowing: boolean; followersCount: number }>(
        `/api/users/${profile.id}/follow`,
        { method: 'POST' }
      );
      setProfile({
        ...profile,
        isFollowing: res.isFollowing,
        followersCount: res.followersCount,
      });
      if (res.isFollowing && !profile.canViewPosts) {
        loadProfile();
      }
    } catch {
      // Ignore
    }
  }

  async function openConnections(type: 'followers' | 'following') {
    if (!profile) return;
    setConnectionsModal(type);
    setLoadingConnections(true);
    try {
      const res = await apiRequest<{ users: UserSummary[] }>(
        `/api/users/${encodeURIComponent(profile.username)}/connections?type=${type}`
      );
      setConnectionsList(res.users);
    } catch {
      setConnectionsList([]);
    } finally {
      setLoadingConnections(false);
    }
  }

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse">
        <div className="h-44 bg-slate-200" />
        <div className="p-6 space-y-3">
          <div className="w-20 h-20 rounded-full bg-slate-200 -mt-14 border-4 border-white" />
          <div className="h-5 bg-slate-200 rounded w-48" />
          <div className="h-4 bg-slate-100 rounded w-72" />
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <p className="font-display font-semibold text-slate-900">
          {error || 'Profile unavailable'}
        </p>
      </div>
    );
  }

  const isOnline = profile.isOnline || onlineUserIds.includes(profile.id);

  return (
    <div className="max-w-3xl space-y-5">
      {/* Profile Header Card */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="h-44 sm:h-52 bg-slate-200 relative overflow-hidden">
          {isSafeMediaUrl(profile.coverUrl) ? (
            <img
              src={profile.coverUrl}
              alt={`${profile.fullName} cover banner`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200" />
          )}
        </div>

        <div className="px-5 sm:px-6 pb-6">
          <div className="flex flex-wrap items-end justify-between gap-4 -mt-12 relative z-10">
            <div className="rounded-full ring-4 ring-white bg-white">
              <Avatar
                src={profile.avatarUrl}
                name={profile.fullName}
                size="xl"
                isOnline={isOnline}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3">
              {profile.isOwner ? (
                <>
                  <button
                    type="button"
                    onClick={openEditModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-neutral-900 bg-white border border-neutral-300 hover:bg-neutral-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </button>
                  {onOpenSettings ? (
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200/80 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Settings</span>
                    </button>
                  ) : null}
                  {currentUser.role === 'ADMIN' && onOpenAdmin ? (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Admin</span>
                    </button>
                  ) : null}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onStartMessage(profile.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Message</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleFollow}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      profile.isFollowing
                        ? 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                        : 'bg-blue-600 text-white hover:bg-blue-700'
                    }`}
                  >
                    {profile.isFollowing ? (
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
                </>
              )}
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  {profile.fullName}
                </h1>
                {profile.role === 'ADMIN' ? (
                  <span className="text-xs font-medium text-blue-700">· Administrator</span>
                ) : null}
              </div>
              <p className="text-sm text-slate-500">
                @{profile.username}
                {profile.headline ? ` · ${profile.headline}` : ''}
              </p>
            </div>

            {profile.bio ? (
              <p className="text-sm text-slate-700 leading-relaxed max-w-2xl whitespace-pre-wrap">
                {profile.bio}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 pt-1">
              {profile.location ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {profile.location}
                </span>
              ) : null}
              {isSafeMediaUrl(profile.website) ? (
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                  {profile.website.replace(/^https?:\/\//, '')}
                </a>
              ) : null}
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Joined{' '}
                {new Date(profile.createdAt).toLocaleDateString('en-US', {
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            </div>

            <div className="flex items-center gap-5 pt-3 border-t border-slate-100 text-sm tabular-nums">
              <span className="text-slate-600">
                <strong className="font-semibold text-slate-900">{profile.postsCount}</strong> Posts
              </span>
              <button
                type="button"
                onClick={() => openConnections('followers')}
                className="text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <strong className="font-semibold text-slate-900">{profile.followersCount}</strong>{' '}
                Followers
              </button>
              <button
                type="button"
                onClick={() => openConnections('following')}
                className="text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <strong className="font-semibold text-slate-900">{profile.followingCount}</strong>{' '}
                Following
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Post Composer on own profile */}
      {profile.isOwner ? (
        <PostComposer
          currentUser={currentUser}
          onPostCreated={(newPost) => {
            setNewlyCreatedIds((prev) => {
              const next = new Set(prev);
              next.add(newPost.id);
              return next;
            });
            setPosts((prev) => [newPost, ...prev]);
            setProfile((prev) => (prev ? { ...prev, postsCount: prev.postsCount + 1 } : prev));
          }}
        />
      ) : null}

      {/* User Posts */}
      {!profile.canViewPosts ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <Lock className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="font-display font-semibold text-slate-900">This account is private</p>
          <p className="text-sm text-slate-500">
            Follow @{profile.username} to view their posts and updates.
          </p>
        </div>
      ) : posts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="font-display font-semibold text-slate-900">No posts published yet</p>
          <p className="text-sm text-slate-500 mt-1">
            {profile.isOwner
              ? 'Share your first update using the composer above.'
              : `@${profile.username} hasn’t shared any posts yet.`}
          </p>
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
              onPostUpdated={(updated) =>
                setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
              }
              onPostDeleted={(postId) => {
                setPosts((prev) => prev.filter((p) => p.id !== postId));
                setProfile((prev) =>
                  prev ? { ...prev, postsCount: Math.max(0, prev.postsCount - 1) } : prev
                );
              }}
            />
          ))}
        </div>
      )}

      {/* Animated Edit Profile Modal */}
      <AnimatedModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        ariaLabel="Edit profile"
        maxWidthClass="max-w-lg"
      >
        <div className="bg-white border border-slate-200 rounded-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">Edit Profile</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError ? (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {editError}
              </div>
            ) : null}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Cover & Avatar Upload Pickers */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-700">
                  Cover & Profile Photo
                </span>
                <div className="relative h-28 rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
                  {isSafeMediaUrl(editCoverUrl) ? (
                    <img
                      src={editCoverUrl}
                      alt="Cover preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : null}
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => handleUploadMedia(e, 'cover')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    disabled={uploadingField !== null}
                    className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/90 hover:bg-white text-slate-800 rounded-lg border border-slate-200 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{uploadingField === 'cover' ? 'Uploading...' : 'Change Cover'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <Avatar src={editAvatarUrl} name={editFullName || profile.fullName} size="lg" />
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => handleUploadMedia(e, 'avatar')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={uploadingField !== null}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{uploadingField === 'avatar' ? 'Uploading...' : 'Upload Avatar'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">Headline</label>
                <input
                  type="text"
                  maxLength={140}
                  value={editHeadline}
                  onChange={(e) => setEditHeadline(e.target.value)}
                  placeholder="BCA Student · Full-Stack Developer"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">Bio</label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">Location</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    placeholder="City, Country"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">Website</label>
                  <input
                    type="url"
                    value={editWebsite}
                    onChange={(e) => setEditWebsite(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit || uploadingField !== null}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
      </AnimatedModal>

      {/* Animated Followers / Following Modal */}
      <AnimatedModal
        open={connectionsModal !== null}
        onClose={() => setConnectionsModal(null)}
        ariaLabel="Profile connections"
        maxWidthClass="max-w-md"
      >
        <div className="bg-white border border-slate-200 rounded-xl w-full max-h-[75vh] flex flex-col shadow-xl">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display font-semibold text-base text-slate-900 capitalize">
              {connectionsModal || 'Connections'}
            </h3>
            <button
              type="button"
              onClick={() => setConnectionsModal(null)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4 overflow-y-auto flex-1">
            {loadingConnections ? (
              <p className="text-xs text-slate-500 text-center py-6">Loading...</p>
            ) : connectionsList.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-6">
                No {connectionsModal} yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {connectionsList.map((u) => (
                  <li key={u.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setConnectionsModal(null);
                        onSelectProfile(u.username);
                      }}
                      className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                    >
                      <Avatar src={u.avatarUrl} name={u.fullName} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {u.fullName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">@{u.username}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </AnimatedModal>
    </div>
  );
}
