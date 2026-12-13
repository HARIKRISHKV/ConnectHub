import { Router } from 'express';
import { prisma } from '../prisma.ts';
import { requireAuth, type AuthenticatedRequest } from '../auth.ts';

const router = Router();

router.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.id;
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: meId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          actor: {
            select: { id: true, username: true, fullName: true, avatarUrl: true },
          },
          post: {
            select: { id: true, content: true, imageUrl: true },
          },
        },
      }),
      prisma.notification.count({
        where: { userId: meId, isRead: false },
      }),
    ]);

    res.json({ notifications, unreadCount });
  } catch {
    res.status(500).json({ error: 'Failed to load notifications.' });
  }
});

router.patch('/read-all', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true },
    });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to mark notifications as read.' });
  }
});

router.patch('/:id/read', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const id = String(req.params.id || '');
    await prisma.notification.updateMany({
      where: { id, userId: req.user!.id },
      data: { isRead: true },
    });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to update notification.' });
  }
});

export default router;
