import { Router } from 'express';
import { prisma } from '../prisma.ts';
import { requireAuth, type AuthenticatedRequest } from '../auth.ts';
import { emitToUser, isUserOnline } from '../socket.ts';

const router = Router();

router.get('/conversations', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.id;

    const messages = await prisma.message.findMany({
      where: {
        OR: [{ senderId: meId }, { receiverId: meId }],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        sender: {
          select: { id: true, username: true, fullName: true, headline: true, avatarUrl: true, showOnlineStatus: true },
        },
        receiver: {
          select: { id: true, username: true, fullName: true, headline: true, avatarUrl: true, showOnlineStatus: true },
        },
      },
    });

    const convMap = new Map<
      string,
      {
        partner: {
          id: string;
          username: string;
          fullName: string;
          headline: string;
          avatarUrl: string;
          isOnline: boolean;
        };
        lastMessage: {
          id: string;
          content: string;
          senderId: string;
          createdAt: Date;
          isRead: boolean;
        };
        unreadCount: number;
      }
    >();

    for (const msg of messages) {
      const isOutgoing = msg.senderId === meId;
      const partnerRaw = isOutgoing ? msg.receiver : msg.sender;
      const partnerId = partnerRaw.id;

      if (!convMap.has(partnerId)) {
        convMap.set(partnerId, {
          partner: {
            id: partnerRaw.id,
            username: partnerRaw.username,
            fullName: partnerRaw.fullName,
            headline: partnerRaw.headline,
            avatarUrl: partnerRaw.avatarUrl,
            isOnline: partnerRaw.showOnlineStatus && isUserOnline(partnerRaw.id),
          },
          lastMessage: {
            id: msg.id,
            content: msg.content,
            senderId: msg.senderId,
            createdAt: msg.createdAt,
            isRead: msg.isRead,
          },
          unreadCount: 0,
        });
      }

      if (!isOutgoing && !msg.isRead) {
        convMap.get(partnerId)!.unreadCount += 1;
      }
    }

    const conversations = Array.from(convMap.values());
    const totalUnread = conversations.reduce((sum, c) => sum + c.unreadCount, 0);

    res.json({ conversations, totalUnread });
  } catch {
    res.status(500).json({ error: 'Failed to load conversations.' });
  }
});

router.get('/:partnerId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.id;
    const partnerId = String(req.params.partnerId || '');

    const partner = await prisma.user.findUnique({
      where: { id: partnerId },
      select: {
        id: true,
        username: true,
        fullName: true,
        headline: true,
        avatarUrl: true,
        showOnlineStatus: true,
        allowMessagesFrom: true,
        isSuspended: true,
      },
    });

    if (!partner || partner.isSuspended) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    await prisma.message.updateMany({
      where: { senderId: partnerId, receiverId: meId, isRead: false },
      data: { isRead: true },
    });

    const messages = await prisma.message.findMany({
      where: {
        OR: [
          { senderId: meId, receiverId: partnerId },
          { senderId: partnerId, receiverId: meId },
        ],
      },
      orderBy: { createdAt: 'asc' },
      include: {
        sender: { select: { id: true, username: true, fullName: true, avatarUrl: true } },
        receiver: { select: { id: true, username: true, fullName: true, avatarUrl: true } },
      },
    });

    res.json({
      partner: {
        id: partner.id,
        username: partner.username,
        fullName: partner.fullName,
        headline: partner.headline,
        avatarUrl: partner.avatarUrl,
        isOnline: partner.showOnlineStatus && isUserOnline(partner.id),
      },
      messages,
    });
  } catch {
    res.status(500).json({ error: 'Failed to load messages.' });
  }
});

router.post('/:partnerId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.id;
    const partnerId = String(req.params.partnerId || '');
    const content = String(req.body?.content || '').trim();

    if (!content || content.length > 2000) {
      res.status(400).json({ error: 'Message must be between 1 and 2000 characters.' });
      return;
    }
    if (partnerId === meId) {
      res.status(400).json({ error: 'Cannot message yourself.' });
      return;
    }

    const receiver = await prisma.user.findUnique({
      where: { id: partnerId },
      select: { id: true, allowMessagesFrom: true, isSuspended: true },
    });
    if (!receiver || receiver.isSuspended) {
      res.status(404).json({ error: 'Recipient not found.' });
      return;
    }

    if (receiver.allowMessagesFrom === 'FOLLOWING') {
      const follows = await prisma.follow.findUnique({
        where: { followerId_followingId: { followerId: receiver.id, followingId: meId } },
      });
      if (!follows) {
        res.status(403).json({ error: 'This user only accepts messages from people they follow.' });
        return;
      }
    }

    const message = await prisma.message.create({
      data: { senderId: meId, receiverId: partnerId, content },
      include: {
        sender: { select: { id: true, username: true, fullName: true, avatarUrl: true } },
        receiver: { select: { id: true, username: true, fullName: true, avatarUrl: true } },
      },
    });

    const notification = await prisma.notification.create({
      data: {
        userId: partnerId,
        actorId: meId,
        type: 'MESSAGE',
        message: `sent you a message: "${content.slice(0, 60)}${content.length > 60 ? '...' : ''}"`,
      },
      include: {
        actor: { select: { id: true, username: true, fullName: true, avatarUrl: true } },
      },
    });

    emitToUser(partnerId, 'message:new', message);
    emitToUser(meId, 'message:new', message);
    emitToUser(partnerId, 'notification:new', notification);

    res.status(201).json({ message });
  } catch {
    res.status(500).json({ error: 'Failed to send message.' });
  }
});

export default router;
