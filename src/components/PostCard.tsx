import { useEffect, useState, type FormEvent } from 'react';
import {
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  Trash2,
  Flag,
  Send,
  Check,
  X,
  MoreHorizontal,
  Link2,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { formatRelativeTime, isSafeMediaUrl } from '../lib/format';
import { Avatar } from './Avatar';
import { AnimatedModal } from './AnimatedModal';
import { AnimatedDropdown } from './AnimatedDropdown';
import type { AuthUser, CommentItem, PostItem } from '../types';

interface PostCardProps {
  post: PostItem;
  currentUser: AuthUser;
  isNew?: boolean;
  onSelectProfile: (username: string) => void;
  onPostUpdated: (updated: PostItem) => void;
  onPostDeleted: (postId: string) => void;
}

const REPORT_REASONS = [
  'Spam or misleading content',
  'Harassment or abusive language',
  'Inappropriate media',
  'Misinformation',
  'Other',
];

export function PostCard({
  post,
  currentUser,
  isNew = false,
  onSelectProfile,
  onPostUpdated,
  onPostDeleted,
}: PostCardProps) {
  const [entered, setEntered] = useState(!isNew);
  const [exiting, setExiting] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [commentsMounted, setCommentsMounted] = useState(false);
  const [commentsVisible, setCommentsVisible] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [sharedFeedback, setSharedFeedback] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportStatus, setReportStatus] = useState('');
  const [deleting, setDeleting] = useState(false);

  const canDelete = post.author.id === currentUser.id || currentUser.role === 'ADMIN';

  // Smooth entrance animation for newly created feed posts
  useEffect(() => {
    if (!isNew) return;
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => setEntered(true));
    });
    return () => cancelAnimationFrame(raf);
  }, [isNew]);

  // Smooth entrance & exit transition for the inline comments drawer
  useEffect(() => {
    if (showComments) {
      setCommentsMounted(true);
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => setCommentsVisible(true));
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setCommentsVisible(false);
      const timer = window.setTimeout(() => setCommentsMounted(false), 200);
      return () => window.clearTimeout(timer);
    }
  }, [showComments]);

  async function handleToggleLike() {
    const optimisticLiked = !post.isLiked;
    const optimisticCount = post.likesCount + (optimisticLiked ? 1 : -1);
    onPostUpdated({ ...post, isLiked: optimisticLiked, likesCount: optimisticCount });

    try {
      const res = await apiRequest<{ isLiked: boolean; likesCount: number }>(
        `/api/posts/${post.id}/like`,
        { method: 'POST' }
      );
      onPostUpdated({ ...post, isLiked: res.isLiked, likesCount: res.likesCount });
    } catch {
      onPostUpdated(post);
    }
  }

  async function handleToggleBookmark() {
    const optimistic = !post.isBookmarked;
    onPostUpdated({ ...post, isBookmarked: optimistic });
    try {
      const res = await apiRequest<{ isBookmarked: boolean }>(
        `/api/posts/${post.id}/bookmark`,
        { method: 'POST' }
      );
      onPostUpdated({ ...post, isBookmarked: res.isBookmarked });
    } catch {
      onPostUpdated(post);
    }
  }

  async function handleShare() {
    try {
      const res = await apiRequest<{ shareCount: number }>(`/api/posts/${post.id}/share`, {
        method: 'POST',
      });
      onPostUpdated({ ...post, shareCount: res.shareCount });
      const shareUrl = `${window.location.origin}/#post/${post.id}`;
      navigator.clipboard?.writeText(shareUrl).catch(() => {});
      setSharedFeedback(true);
      setTimeout(() => setSharedFeedback(false), 1800);
    } catch {
      // Ignore transient share error
    }
  }

  async function handleToggleComments() {
    const next = !showComments;
    setShowComments(next);
    if (next && comments.length === 0) {
      setLoadingComments(true);
      try {
        const res = await apiRequest<{ comments: CommentItem[] }>(
          `/api/posts/${post.id}/comments`
        );
        setComments(res.comments);
      } catch {
        // Ignore
      } finally {
        setLoadingComments(false);
      }
    }
  }

  async function handleAddComment(e: FormEvent) {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    setSubmittingComment(true);
    try {
      const res = await apiRequest<{ comment: CommentItem }>(
        `/api/posts/${post.id}/comments`,
        { method: 'POST', body: { content: trimmed } }
      );
      setComments((prev) => [...prev, res.comment]);
      setCommentText('');
      onPostUpdated({ ...post, commentsCount: post.commentsCount + 1 });
    } catch {
      // Ignore
    } finally {
      setSubmittingComment(false);
    }
  }

  async function handleDeleteComment(commentId: string) {
    try {
      await apiRequest(`/api/posts/${post.id}/comments/${commentId}`, { method: 'DELETE' });
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      onPostUpdated({ ...post, commentsCount: Math.max(0, post.commentsCount - 1) });
    } catch {
      // Ignore
    }
  }

  async function handleDeletePost() {
    setMenuOpen(false);
    setDeleting(true);
    try {
      await apiRequest(`/api/posts/${post.id}`, { method: 'DELETE' });
      setExiting(true);
      window.setTimeout(() => {
        onPostDeleted(post.id);
      }, 200);
    } catch {
      setDeleting(false);
    }
  }

  async function handleSubmitReport(e: FormEvent) {
    e.preventDefault();
    setReportStatus('');
    try {
      await apiRequest(`/api/posts/${post.id}/report`, {
        method: 'POST',
        body: { reason: reportReason, details: reportDetails },
      });
      setReportStatus('Report submitted for administrator review.');
      setReportDetails('');
      setTimeout(() => {
        setShowReportModal(false);
        setReportStatus('');
      }, 1200);
    } catch (err) {
      setReportStatus(err instanceof ApiError ? err.message : 'Unable to submit report.');
    }
  }

  return (
    <article
      className={`bg-white border border-slate-200 rounded-xl transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none motion-reduce:transform-none ${
        exiting
          ? 'opacity-0 scale-[0.98] -translate-y-1 pointer-events-none'
          : entered
          ? 'opacity-100 scale-100 translate-y-0'
          : 'opacity-0 scale-[0.99] -translate-y-2'
      }`}
    >
      <div className="p-4 sm:p-5 space-y-3.5">
        {/* Post Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onSelectProfile(post.author.username)}
              className="shrink-0 cursor-pointer"
            >
              <Avatar src={post.author.avatarUrl} name={post.author.fullName} size="md" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => onSelectProfile(post.author.username)}
                  className="font-display font-semibold text-sm text-slate-900 hover:underline truncate cursor-pointer"
                >
                  {post.author.fullName}
                </button>
                <span className="text-xs text-slate-400">@{post.author.username}</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                {post.author.headline ? (
                  <>
                    <span className="truncate max-w-[260px]">{post.author.headline}</span>
                    <span aria-hidden="true">·</span>
                  </>
                ) : null}
                <time dateTime={post.createdAt} className="whitespace-nowrap">
                  {formatRelativeTime(post.createdAt)}
                </time>
                {post.visibility === 'FOLLOWERS' ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Followers</span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          {/* Post Actions Dropdown */}
          <div className="relative shrink-0">
            <button
              type="button"
              aria-label="Post options"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            <AnimatedDropdown
              open={menuOpen}
              onClose={() => setMenuOpen(false)}
              align="right"
              widthClass="w-44"
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  handleShare();
                }}
                className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 text-slate-400" />
                <span>Copy post link</span>
              </button>

              {post.author.id !== currentUser.id ? (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setShowReportModal(true);
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5 text-slate-400" />
                  <span>Report post</span>
                </button>
              ) : null}

              {canDelete ? (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeletePost}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deleting ? 'Deleting...' : 'Delete post'}</span>
                </button>
              ) : null}
            </AnimatedDropdown>
          </div>
        </div>

        {/* Post Text */}
        {post.content ? (
          <p className="text-[15px] text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
            {post.content}
          </p>
        ) : null}

        {/* Post Media */}
        {isSafeMediaUrl(post.imageUrl) && !imageFailed ? (
          <div className="rounded-lg overflow-hidden border border-slate-100 bg-slate-100">
            <img
              src={post.imageUrl}
              alt={`Attachment shared by ${post.author.fullName}`}
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="w-full max-h-[460px] object-cover"
            />
          </div>
        ) : null}

        {/* Action Bar */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={handleToggleLike}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors tabular-nums cursor-pointer ${
                post.isLiked
                  ? 'text-red-600 bg-red-50/70'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Heart className={`w-4 h-4 ${post.isLiked ? 'fill-red-600 text-red-600' : ''}`} />
              <span>{post.likesCount}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleComments}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors tabular-nums cursor-pointer ${
                showComments
                  ? 'text-blue-600 bg-blue-50/70'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
              <span>{post.commentsCount}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors tabular-nums cursor-pointer"
            >
              {sharedFeedback ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-700">Link copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  <span>{post.shareCount}</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleBookmark}
            aria-label={post.isBookmarked ? 'Remove bookmark' : 'Bookmark post'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              post.isBookmarked
                ? 'text-blue-600 bg-blue-50/70'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Bookmark
              className={`w-4 h-4 ${post.isBookmarked ? 'fill-blue-600 text-blue-600' : ''}`}
            />
            <span className="hidden sm:inline">{post.isBookmarked ? 'Saved' : 'Save'}</span>
          </button>
        </div>

        {/* Animated Comments Drawer */}
        {commentsMounted ? (
          <div
            className={`pt-3 border-t border-slate-100 space-y-3 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
              commentsVisible
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 -translate-y-1.5 pointer-events-none'
            }`}
          >
            <form onSubmit={handleAddComment} className="flex items-center gap-2">
              <Avatar src={currentUser.avatarUrl} name={currentUser.fullName} size="xs" />
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment..."
                maxLength={800}
                className="flex-1 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600 transition-colors"
              />
              <button
                type="submit"
                disabled={submittingComment || !commentText.trim()}
                aria-label="Submit comment"
                className="p-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white rounded-lg transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>

            {loadingComments ? (
              <p className="text-xs text-slate-400 py-2">Loading comments...</p>
            ) : comments.length === 0 ? (
              <p className="text-xs text-slate-400 py-1">
                No comments yet. Start the conversation above.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {comments.map((comment) => {
                  const canDeleteComment =
                    comment.author.id === currentUser.id ||
                    post.author.id === currentUser.id ||
                    currentUser.role === 'ADMIN';
                  return (
                    <li key={comment.id} className="py-2.5 flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectProfile(comment.author.username)}
                        className="shrink-0 mt-0.5 cursor-pointer"
                      >
                        <Avatar
                          src={comment.author.avatarUrl}
                          name={comment.author.fullName}
                          size="xs"
                        />
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs min-w-0">
                            <button
                              type="button"
                              onClick={() => onSelectProfile(comment.author.username)}
                              className="font-semibold text-slate-900 hover:underline truncate cursor-pointer"
                            >
                              {comment.author.fullName}
                            </button>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-400 whitespace-nowrap">
                              {formatRelativeTime(comment.createdAt)}
                            </span>
                          </div>
                          {canDeleteComment ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(comment.id)}
                              className="text-xs text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                            >
                              Delete
                            </button>
                          ) : null}
                        </div>
                        <p className="text-sm text-slate-700 mt-0.5 break-words">
                          {comment.content}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}
      </div>

      {/* Animated Report Modal */}
      <AnimatedModal
        open={showReportModal}
        onClose={() => setShowReportModal(false)}
        ariaLabel="Report post"
        maxWidthClass="max-w-md"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-base text-slate-900">Report Post</h3>
            <button
              type="button"
              onClick={() => setShowReportModal(false)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleSubmitReport} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Reason</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Additional context (optional)
              </label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Briefly describe what violates community guidelines..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 resize-none"
              />
            </div>
            {reportStatus ? <p className="text-xs text-slate-700">{reportStatus}</p> : null}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      </AnimatedModal>
    </article>
  );
}
