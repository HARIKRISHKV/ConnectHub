import { Router } from 'express';
import { prisma } from '../prisma.ts';
import { requireAuth, sanitizeUrl, type AuthenticatedRequest } from '../auth.ts';
import { deleteLocalUploadIfOwned } from '../uploads.ts';
import { emitToUser } from '../socket.ts';

const router = Router();

const AUTHOR_SELECT = {
  id: true,
  username: true,
  fullName: true,
  headline: true,
  avatarUrl: true,
  role: true,
};

function formatPost(post: {
  id: string;
  content: string;
  imageUrl: string;
  visibility: string;
  shareCount: number;
  createdAt: Date;
  author: {
    id: string;
    username: string;
    fullName: string;
    headline: string;
    avatarUrl: string;
    role: string;
  };
  likes: { id: string }[];
  bookmarks: { id: string }[];
  _count: { likes: number; comments: number };
}) {
  return {
    id: post.id,
    content: post.content,
    imageUrl: post.imageUrl,
    visibility: post.visibility,
    shareCount: post.shareCount,
    createdAt: post.createdAt,
    author: post.author,
    likesCount: post._count.likes,
    commentsCount: post._count.comments,
    isLiked: post.likes.length > 0,
    isBookmarked: post.bookmarks.length > 0,
  };
}

// Public preview for the unauthenticated landing panel (real SQLite data, read-only public posts)
router.get('/public-preview', async (_req, res) => {
  try {
    const [posts, userCount, postCount] = await Promise.all([
      prisma.post.findMany({
        where: { visibility: 'PUBLIC', author: { isSuspended: false, isPrivate: false } },
        orderBy: { createdAt: 'desc' },
        take: 3,
        include: {
          author: { select: AUTHOR_SELECT },
          _count: { select: { likes: true, comments: true } },
        },
      }),
      prisma.user.count({ where: { isSuspended: false } }),
      prisma.post.count({ where: { visibility: 'PUBLIC' } }),
    ]);

    res.json({
      stats: { members: userCount, posts: postCount },
      posts: posts.map((p) => ({
        id: p.id,
        content: p.content,
        imageUrl: p.imageUrl,
        createdAt: p.createdAt,
        author: p.author,
        likesCount: p._count.likes,
        commentsCount: p._count.comments,
      })),
    });
  } catch {
    res.status(500).json({ error: 'Failed to load public preview.' });
  }
});

router.get('/feed', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.id;
    const filter = String(req.query.filter || 'for-you');

    if (filter === 'bookmarked') {
      const bookmarks = await prisma.bookmark.findMany({
        where: { userId: meId },
        orderBy: { createdAt: 'desc' },
        include: {
          post: {
            include: {
              author: { select: AUTHOR_SELECT },
              likes: { where: { userId: meId }, select: { id: true } },
              bookmarks: { where: { userId: meId }, select: { id: true } },
              _count: { select: { likes: true, comments: true } },
            },
          },
        },
      });
      res.json({ posts: bookmarks.map((b) => formatPost(b.post)) });
      return;
    }

    const followingRows = await prisma.follow.findMany({
      where: { followerId: meId },
      select: { followingId: true },
    });
    const followingIds = followingRows.map((r) => r.followingId);

    const whereClause =
      filter === 'following'
        ? {
            authorId: { in: [meId, ...followingIds] },
            author: { isSuspended: false },
          }
        : {
            author: { isSuspended: false },
            OR: [
              { authorId: meId },
              { authorId: { in: followingIds } },
              { visibility: 'PUBLIC', author: { isPrivate: false } },
            ],
          };

    const posts = await prisma.post.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      take: 40,
      include: {
        author: { select: AUTHOR_SELECT },
        likes: { where: { userId: meId }, select: { id: true } },
        bookmarks: { where: { userId: meId }, select: { id: true } },
        _count: { select: { likes: true, comments: true } },
      },
    });

    res.json({ posts: posts.map(formatPost) });
  } catch {
    res.status(500).json({ error: 'Failed to load feed.' });
  }
});

router.get('/explore', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.id;
    const q = String(req.query.q || '').trim();
    const sort = req.query.sort === 'popular' ? 'popular' : 'recent';

    const posts = await prisma.post.findMany({
      where: {
        visibility: 'PUBLIC',
        author: { isSuspended: false, isPrivate: false },
        ...(q
          ? {
              OR: [
                { content: { contains: q } },
                { author: { fullName: { contains: q } } },
                { author: { username: { contains: q } } },
              ],
            }
          : {}),
      },
      orderBy:
        sort === 'popular'
          ? [{ likes: { _count: 'desc' } }, { createdAt: 'desc' }]
          : [{ createdAt: 'desc' }],
      take: 40,
      include: {
        author: { select: AUTHOR_SELECT },
        likes: { where: { userId: meId }, select: { id: true } },
        bookmarks: { where: { userId: meId }, select: { id: true } },
        _count: { select: { likes: true, comments: true } },
      },
    });

    res.json({ posts: posts.map(formatPost) });
  } catch {
    res.status(500).json({ error: 'Failed to load explore posts.' });
  }
});

router.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.id;
    const content = String(req.body?.content || '').trim();
    const imageUrl = sanitizeUrl(req.body?.imageUrl);
    const visibility = req.body?.visibility === 'FOLLOWERS' ? 'FOLLOWERS' : 'PUBLIC';

    if (!content && !imageUrl) {
      res.status(400).json({ error: 'Please write something or attach an image.' });
      return;
    }
    if (content.length > 2000) {
      res.status(400).json({ error: 'Post content cannot exceed 2000 characters.' });
      return;
    }

    const post = await prisma.post.create({
      data: {
        authorId: meId,
        content,
        imageUrl,
        visibility,
      },
      include: {
        author: { select: AUTHOR_SELECT },
        likes: { where: { userId: meId }, select: { id: true } },
        bookmarks: { where: { userId: meId }, select: { id: true } },
        _count: { select: { likes: true, comments: true } },
      },
    });

    res.status(201).json({ post: formatPost(post) });
  } catch {
    res.status(500).json({ error: 'Failed to create post.' });
  }
});

router.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const postId = String(req.params.id || '');
    const post = await prisma.post.findUnique({ where: { id: postId } });
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    if (post.authorId !== req.user!.id && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'You can only delete your own posts.' });
      return;
    }

    await prisma.post.delete({ where: { id: postId } });
    deleteLocalUploadIfOwned(post.imageUrl);

    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete post.' });
  }
});

router.post('/:id/like', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const postId = String(req.params.id || '');
    const meId = req.user!.id;

    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: { id: true, authorId: true },
    });
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    const existing = await prisma.like.findUnique({
      where: { userId_postId: { userId: meId, postId } },
    });

    let isLiked = false;
    if (existing) {
      await prisma.like.delete({ where: { id: existing.id } });
      isLiked = false;
    } else {
      await prisma.like.create({ data: { userId: meId, postId } });
      isLiked = true;

      if (post.authorId !== meId) {
        const notification = await prisma.notification.create({
          data: {
            userId: post.authorId,
            actorId: meId,
            type: 'LIKE',
            postId,
            message: 'liked your post.',
          },
          include: {
            actor: { select: { id: true, username: true, fullName: true, avatarUrl: true } },
          },
        });
        emitToUser(post.authorId, 'notification:new', notification);
      }
    }

    const likesCount = await prisma.like.count({ where: { postId } });
    res.json({ isLiked, likesCount });
  } catch {
    res.status(500).json({ error: 'Failed to update like.' });
  }
});

router.post('/:id/bookmark', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const postId = String(req.params.id || '');
    const meId = req.user!.id;

    const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true } });
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    const existing = await prisma.bookmark.findUnique({
      where: { userId_postId: { userId: meId, postId } },
    });

    let isBookmarked = false;
    if (existing) {
      await prisma.bookmark.delete({ where: { id: existing.id } });
      isBookmarked = false;
    } else {
      await prisma.bookmark.create({ data: { userId: meId, postId } });
      isBookmarked = true;
    }

    res.json({ isBookmarked });
  } catch {
    res.status(500).json({ error: 'Failed to update bookmark.' });
  }
});

router.post('/:id/share', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const postId = String(req.params.id || '');
    const meId = req.user!.id;

    const post = await prisma.post.update({
      where: { id: postId },
      data: { shareCount: { increment: 1 } },
      select: { id: true, authorId: true, shareCount: true },
    });

    if (post.authorId !== meId) {
      const notification = await prisma.notification.create({
        data: {
          userId: post.authorId,
          actorId: meId,
          type: 'SHARE',
          postId,
          message: 'shared your post.',
        },
        include: {
          actor: { select: { id: true, username: true, fullName: true, avatarUrl: true } },
        },
      });
      emitToUser(post.authorId, 'notification:new', notification);
    }

    res.json({ shareCount: post.shareCount });
  } catch {
    res.status(500).json({ error: 'Failed to share post.' });
  }
});

router.get('/:id/comments', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const postId = String(req.params.id || '');
    const comments = await prisma.comment.findMany({
      where: { postId },
      orderBy: { createdAt: 'asc' },
      include: {
        author: { select: AUTHOR_SELECT },
      },
    });
    res.json({ comments });
  } catch {
    res.status(500).json({ error: 'Failed to load comments.' });
  }
});

router.post('/:id/comments', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const postId = String(req.params.id || '');
    const meId = req.user!.id;
    const content = String(req.body?.content || '').trim();

    if (!content || content.length > 800) {
      res.status(400).json({ error: 'Comment must be between 1 and 800 characters.' });
      return;
    }

    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: { id: true, authorId: true },
    });
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    const comment = await prisma.comment.create({
      data: { postId, authorId: meId, content },
      include: { author: { select: AUTHOR_SELECT } },
    });

    if (post.authorId !== meId) {
      const notification = await prisma.notification.create({
        data: {
          userId: post.authorId,
          actorId: meId,
          type: 'COMMENT',
          postId,
          message: `commented: "${content.slice(0, 60)}${content.length > 60 ? '...' : ''}"`,
        },
        include: {
          actor: { select: { id: true, username: true, fullName: true, avatarUrl: true } },
        },
      });
      emitToUser(post.authorId, 'notification:new', notification);
    }

    res.status(201).json({ comment });
  } catch {
    res.status(500).json({ error: 'Failed to post comment.' });
  }
});

router.delete('/:postId/comments/:commentId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const commentId = String(req.params.commentId || '');
    const comment = await prisma.comment.findUnique({
      where: { id: commentId },
      include: { post: { select: { authorId: true } } },
    });
    if (!comment) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }
    if (
      comment.authorId !== req.user!.id &&
      comment.post.authorId !== req.user!.id &&
      req.user!.role !== 'ADMIN'
    ) {
      res.status(403).json({ error: 'Not authorized to delete this comment.' });
      return;
    }
    await prisma.comment.delete({ where: { id: commentId } });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete comment.' });
  }
});

router.post('/:id/report', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const postId = String(req.params.id || '');
    const reason = String(req.body?.reason || '').trim().slice(0, 120);
    const details = String(req.body?.details || '').trim().slice(0, 600);

    if (!reason) {
      res.status(400).json({ error: 'Please select a reason for reporting this post.' });
      return;
    }

    const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true } });
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    const report = await prisma.report.create({
      data: {
        reporterId: req.user!.id,
        postId,
        reason,
        details,
        status: 'PENDING',
      },
    });

    res.status(201).json({ report });
  } catch {
    res.status(500).json({ error: 'Failed to submit report.' });
  }
});

export default router;
