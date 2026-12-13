import { Router } from 'express';
import { prisma } from '../prisma.ts';
import { requireAuth, requireAdmin, type AuthenticatedRequest } from '../auth.ts';
import { deleteLocalUploadIfOwned } from '../uploads.ts';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/stats', async (_req, res) => {
  try {
    const [
      totalUsers,
      suspendedUsers,
      totalPosts,
      totalComments,
      totalLikes,
      totalMessages,
      pendingReports,
      totalReports,
      recentUsers,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isSuspended: true } }),
      prisma.post.count(),
      prisma.comment.count(),
      prisma.like.count(),
      prisma.message.count(),
      prisma.report.count({ where: { status: 'PENDING' } }),
      prisma.report.count(),
      prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, fullName: true, username: true, role: true, createdAt: true },
      }),
    ]);

    res.json({
      stats: {
        totalUsers,
        activeUsers: totalUsers - suspendedUsers,
        suspendedUsers,
        totalPosts,
        totalComments,
        totalLikes,
        totalMessages,
        pendingReports,
        totalReports,
      },
      recentUsers,
    });
  } catch {
    res.status(500).json({ error: 'Failed to load platform statistics.' });
  }
});

router.get('/users', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const users = await prisma.user.findMany({
      where: q
        ? {
            OR: [
              { username: { contains: q } },
              { fullName: { contains: q } },
              { email: { contains: q } },
            ],
          }
        : undefined,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        headline: true,
        avatarUrl: true,
        role: true,
        isSuspended: true,
        createdAt: true,
        _count: { select: { posts: true, followers: true, reports: true } },
      },
    });
    res.json({ users });
  } catch {
    res.status(500).json({ error: 'Failed to load users.' });
  }
});

router.patch('/users/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const targetId = String(req.params.id || '');
    const isSuspended =
      typeof req.body?.isSuspended === 'boolean' ? req.body.isSuspended : undefined;
    const role =
      req.body?.role === 'ADMIN' || req.body?.role === 'USER' ? req.body.role : undefined;

    if (targetId === req.user!.id) {
      res.status(400).json({ error: 'You cannot suspend or change your own administrator role.' });
      return;
    }

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: {
        ...(isSuspended !== undefined ? { isSuspended } : {}),
        ...(role !== undefined ? { role } : {}),
      },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        role: true,
        isSuspended: true,
      },
    });
    res.json({ user: updated });
  } catch {
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

router.delete('/users/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const targetId = String(req.params.id || '');
    if (targetId === req.user!.id) {
      res.status(400).json({ error: 'You cannot delete your own administrator account here.' });
      return;
    }
    await prisma.user.delete({ where: { id: targetId } });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete user.' });
  }
});

router.get('/posts', async (_req, res) => {
  try {
    const posts = await prisma.post.findMany({
      orderBy: { createdAt: 'desc' },
      take: 60,
      include: {
        author: {
          select: { id: true, username: true, fullName: true, avatarUrl: true },
        },
        _count: { select: { likes: true, comments: true, reports: true } },
      },
    });
    res.json({ posts });
  } catch {
    res.status(500).json({ error: 'Failed to load posts.' });
  }
});

router.delete('/posts/:id', async (req, res) => {
  try {
    const postId = String(req.params.id || '');
    const post = await prisma.post.findUnique({ where: { id: postId } });
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    await prisma.post.delete({ where: { id: postId } });
    deleteLocalUploadIfOwned(post.imageUrl);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to remove post.' });
  }
});

router.get('/reports', async (_req, res) => {
  try {
    const reports = await prisma.report.findMany({
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: {
        reporter: {
          select: { id: true, username: true, fullName: true },
        },
        post: {
          include: {
            author: { select: { id: true, username: true, fullName: true } },
          },
        },
      },
    });
    res.json({ reports });
  } catch {
    res.status(500).json({ error: 'Failed to load reports.' });
  }
});

router.patch('/reports/:id', async (req, res) => {
  try {
    const reportId = String(req.params.id || '');
    const status = String(req.body?.status || '');
    const removePost = Boolean(req.body?.removePost);

    if (!['PENDING', 'REVIEWED', 'DISMISSED', 'ACTION_TAKEN'].includes(status)) {
      res.status(400).json({ error: 'Invalid report status.' });
      return;
    }

    const report = await prisma.report.findUnique({
      where: { id: reportId },
      include: { post: true },
    });
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }

    if (removePost && report.post) {
      await prisma.post.delete({ where: { id: report.post.id } });
      deleteLocalUploadIfOwned(report.post.imageUrl);
      res.json({ ok: true, postDeleted: true });
      return;
    }

    const updated = await prisma.report.update({
      where: { id: reportId },
      data: { status },
    });
    res.json({ report: updated });
  } catch {
    res.status(500).json({ error: 'Failed to update report.' });
  }
});

export default router;
