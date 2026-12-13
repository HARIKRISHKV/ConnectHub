import { Router } from 'express';
import { prisma } from '../prisma.ts';
import {
  requireAuth,
  hashPassword,
  verifyPassword,
  sanitizeUrl,
  type AuthenticatedRequest,
} from '../auth.ts';
import { emitToUser, isUserOnline } from '../socket.ts';

const router = Router();
const USERNAME_RE = /^[a-zA-Z0-9_]{3,24}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.get('/suggested', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.id;
    const following = await prisma.follow.findMany({
      where: { followerId: meId },
      select: { followingId: true },
    });
    const excludeIds = [meId, ...following.map((f) => f.followingId)];

    const users = await prisma.user.findMany({
      where: {
        id: { notIn: excludeIds },
        isSuspended: false,
      },
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: {
        id: true,
        username: true,
        fullName: true,
        headline: true,
        avatarUrl: true,
        role: true,
        showOnlineStatus: true,
        _count: { select: { followers: true, posts: true } },
      },
    });

    res.json({
      users: users.map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        headline: u.headline,
        avatarUrl: u.avatarUrl,
        role: u.role,
        followersCount: u._count.followers,
        postsCount: u._count.posts,
        isFollowing: false,
        isOnline: u.showOnlineStatus && isUserOnline(u.id),
      })),
    });
  } catch {
    res.status(500).json({ error: 'Failed to load suggested users.' });
  }
});

router.get('/search', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const meId = req.user!.id;

    const users = await prisma.user.findMany({
      where: {
        isSuspended: false,
        ...(q
          ? {
              OR: [
                { username: { contains: q } },
                { fullName: { contains: q } },
                { headline: { contains: q } },
                { bio: { contains: q } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 24,
      select: {
        id: true,
        username: true,
        fullName: true,
        headline: true,
        bio: true,
        avatarUrl: true,
        role: true,
        showOnlineStatus: true,
        _count: { select: { followers: true, following: true, posts: true } },
        followers: { where: { followerId: meId }, select: { id: true } },
      },
    });

    res.json({
      users: users.map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        headline: u.headline,
        bio: u.bio,
        avatarUrl: u.avatarUrl,
        role: u.role,
        followersCount: u._count.followers,
        followingCount: u._count.following,
        postsCount: u._count.posts,
        isFollowing: u.followers.length > 0,
        isOnline: u.showOnlineStatus && isUserOnline(u.id),
      })),
    });
  } catch {
    res.status(500).json({ error: 'User search failed.' });
  }
});

router.get('/:username', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const username = String(req.params.username || '').trim().toLowerCase();
    const meId = req.user!.id;

    const profile = await prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        fullName: true,
        headline: true,
        bio: true,
        location: true,
        website: true,
        avatarUrl: true,
        coverUrl: true,
        role: true,
        isPrivate: true,
        showOnlineStatus: true,
        allowMessagesFrom: true,
        isSuspended: true,
        createdAt: true,
        _count: { select: { followers: true, following: true, posts: true } },
        followers: { where: { followerId: meId }, select: { id: true } },
      },
    });

    if (!profile || (profile.isSuspended && req.user!.role !== 'ADMIN')) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const isOwner = profile.id === meId;
    const isFollowing = profile.followers.length > 0;
    const canViewPosts = !profile.isPrivate || isOwner || isFollowing || req.user!.role === 'ADMIN';

    const posts = canViewPosts
      ? await prisma.post.findMany({
          where: {
            authorId: profile.id,
            ...(isOwner || isFollowing || req.user!.role === 'ADMIN'
              ? {}
              : { visibility: 'PUBLIC' }),
          },
          orderBy: { createdAt: 'desc' },
          include: {
            author: {
              select: { id: true, username: true, fullName: true, headline: true, avatarUrl: true, role: true },
            },
            likes: { where: { userId: meId }, select: { id: true } },
            bookmarks: { where: { userId: meId }, select: { id: true } },
            _count: { select: { likes: true, comments: true } },
          },
        })
      : [];

    res.json({
      profile: {
        id: profile.id,
        username: profile.username,
        fullName: profile.fullName,
        headline: profile.headline,
        bio: profile.bio,
        location: profile.location,
        website: profile.website,
        avatarUrl: profile.avatarUrl,
        coverUrl: profile.coverUrl,
        role: profile.role,
        isPrivate: profile.isPrivate,
        showOnlineStatus: profile.showOnlineStatus,
        allowMessagesFrom: profile.allowMessagesFrom,
        createdAt: profile.createdAt,
        followersCount: profile._count.followers,
        followingCount: profile._count.following,
        postsCount: profile._count.posts,
        isFollowing,
        isOwner,
        canViewPosts,
        isOnline: profile.showOnlineStatus && isUserOnline(profile.id),
      },
      posts: posts.map((p) => ({
        id: p.id,
        content: p.content,
        imageUrl: p.imageUrl,
        visibility: p.visibility,
        shareCount: p.shareCount,
        createdAt: p.createdAt,
        author: p.author,
        likesCount: p._count.likes,
        commentsCount: p._count.comments,
        isLiked: p.likes.length > 0,
        isBookmarked: p.bookmarks.length > 0,
      })),
    });
  } catch {
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

router.get('/:username/connections', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const username = String(req.params.username || '').trim().toLowerCase();
    const type = req.query.type === 'following' ? 'following' : 'followers';
    const meId = req.user!.id;

    const target = await prisma.user.findUnique({ where: { username }, select: { id: true } });
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (type === 'followers') {
      const rows = await prisma.follow.findMany({
        where: { followingId: target.id },
        include: {
          follower: {
            select: {
              id: true,
              username: true,
              fullName: true,
              headline: true,
              avatarUrl: true,
              followers: { where: { followerId: meId }, select: { id: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      res.json({
        users: rows.map((r) => ({
          id: r.follower.id,
          username: r.follower.username,
          fullName: r.follower.fullName,
          headline: r.follower.headline,
          avatarUrl: r.follower.avatarUrl,
          isFollowing: r.follower.followers.length > 0,
        })),
      });
    } else {
      const rows = await prisma.follow.findMany({
        where: { followerId: target.id },
        include: {
          following: {
            select: {
              id: true,
              username: true,
              fullName: true,
              headline: true,
              avatarUrl: true,
              followers: { where: { followerId: meId }, select: { id: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      res.json({
        users: rows.map((r) => ({
          id: r.following.id,
          username: r.following.username,
          fullName: r.following.fullName,
          headline: r.following.headline,
          avatarUrl: r.following.avatarUrl,
          isFollowing: r.following.followers.length > 0,
        })),
      });
    }
  } catch {
    res.status(500).json({ error: 'Failed to load connections.' });
  }
});

router.post('/:id/follow', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const targetId = String(req.params.id || '');
    const meId = req.user!.id;

    if (targetId === meId) {
      res.status(400).json({ error: 'You cannot follow yourself.' });
      return;
    }

    const target = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true, isSuspended: true } });
    if (!target || target.isSuspended) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const existing = await prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: meId, followingId: targetId } },
    });

    let isFollowing = false;
    if (existing) {
      await prisma.follow.delete({ where: { id: existing.id } });
      isFollowing = false;
    } else {
      await prisma.follow.create({ data: { followerId: meId, followingId: targetId } });
      isFollowing = true;

      const notification = await prisma.notification.create({
        data: {
          userId: targetId,
          actorId: meId,
          type: 'FOLLOW',
          message: 'started following you.',
        },
        include: {
          actor: { select: { id: true, username: true, fullName: true, avatarUrl: true } },
        },
      });
      emitToUser(targetId, 'notification:new', notification);
    }

    const followersCount = await prisma.follow.count({ where: { followingId: targetId } });
    res.json({ isFollowing, followersCount });
  } catch {
    res.status(500).json({ error: 'Failed to update follow status.' });
  }
});

router.patch('/me/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.id;
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : undefined;
    const headline = typeof req.body?.headline === 'string' ? req.body.headline.trim().slice(0, 140) : undefined;
    const bio = typeof req.body?.bio === 'string' ? req.body.bio.trim().slice(0, 500) : undefined;
    const location = typeof req.body?.location === 'string' ? req.body.location.trim().slice(0, 100) : undefined;
    const website = typeof req.body?.website === 'string' ? sanitizeUrl(req.body.website) : undefined;
    const avatarUrl = typeof req.body?.avatarUrl === 'string' ? sanitizeUrl(req.body.avatarUrl) : undefined;
    const coverUrl = typeof req.body?.coverUrl === 'string' ? sanitizeUrl(req.body.coverUrl) : undefined;

    if (fullName !== undefined && (fullName.length < 2 || fullName.length > 80)) {
      res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
      return;
    }

    const updated = await prisma.user.update({
      where: { id: meId },
      data: {
        ...(fullName !== undefined ? { fullName } : {}),
        ...(headline !== undefined ? { headline } : {}),
        ...(bio !== undefined ? { bio } : {}),
        ...(location !== undefined ? { location } : {}),
        ...(website !== undefined ? { website } : {}),
        ...(avatarUrl !== undefined ? { avatarUrl } : {}),
        ...(coverUrl !== undefined ? { coverUrl } : {}),
      },
      include: { _count: { select: { followers: true, following: true, posts: true } } },
    });

    res.json({
      user: {
        id: updated.id,
        username: updated.username,
        email: updated.email,
        fullName: updated.fullName,
        headline: updated.headline,
        bio: updated.bio,
        location: updated.location,
        website: updated.website,
        avatarUrl: updated.avatarUrl,
        coverUrl: updated.coverUrl,
        role: updated.role,
        isPrivate: updated.isPrivate,
        showOnlineStatus: updated.showOnlineStatus,
        allowMessagesFrom: updated.allowMessagesFrom,
        createdAt: updated.createdAt,
        followersCount: updated._count.followers,
        followingCount: updated._count.following,
        postsCount: updated._count.posts,
      },
    });
  } catch {
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

router.patch('/me/settings', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.id;
    const username =
      typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : undefined;
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : undefined;
    const isPrivate = typeof req.body?.isPrivate === 'boolean' ? req.body.isPrivate : undefined;
    const showOnlineStatus =
      typeof req.body?.showOnlineStatus === 'boolean' ? req.body.showOnlineStatus : undefined;
    const allowMessagesFrom =
      req.body?.allowMessagesFrom === 'FOLLOWING' || req.body?.allowMessagesFrom === 'EVERYONE'
        ? req.body.allowMessagesFrom
        : undefined;

    if (username !== undefined && !USERNAME_RE.test(username)) {
      res.status(400).json({ error: 'Username must be 3–24 characters (letters, numbers, underscores).' });
      return;
    }
    if (email !== undefined && !EMAIL_RE.test(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    if (username || email) {
      const conflict = await prisma.user.findFirst({
        where: {
          id: { not: meId },
          OR: [
            ...(username ? [{ username }] : []),
            ...(email ? [{ email }] : []),
          ],
        },
        select: { username: true, email: true },
      });
      if (conflict) {
        res.status(409).json({ error: 'Username or email is already used by another account.' });
        return;
      }
    }

    const updated = await prisma.user.update({
      where: { id: meId },
      data: {
        ...(username !== undefined ? { username } : {}),
        ...(email !== undefined ? { email } : {}),
        ...(isPrivate !== undefined ? { isPrivate } : {}),
        ...(showOnlineStatus !== undefined ? { showOnlineStatus } : {}),
        ...(allowMessagesFrom !== undefined ? { allowMessagesFrom } : {}),
      },
      include: { _count: { select: { followers: true, following: true, posts: true } } },
    });

    res.json({
      user: {
        id: updated.id,
        username: updated.username,
        email: updated.email,
        fullName: updated.fullName,
        headline: updated.headline,
        bio: updated.bio,
        location: updated.location,
        website: updated.website,
        avatarUrl: updated.avatarUrl,
        coverUrl: updated.coverUrl,
        role: updated.role,
        isPrivate: updated.isPrivate,
        showOnlineStatus: updated.showOnlineStatus,
        allowMessagesFrom: updated.allowMessagesFrom,
        createdAt: updated.createdAt,
        followersCount: updated._count.followers,
        followingCount: updated._count.following,
        postsCount: updated._count.posts,
      },
    });
  } catch {
    res.status(500).json({ error: 'Failed to save account settings.' });
  }
});

router.post('/me/password', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.id;
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');

    if (!currentPassword || newPassword.length < 8) {
      res.status(400).json({ error: 'Current password and a new password (8+ characters) are required.' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: meId } });
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const newHash = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: meId },
      data: { passwordHash: newHash },
    });

    res.json({ ok: true, message: 'Password updated successfully.' });
  } catch {
    res.status(500).json({ error: 'Failed to update password.' });
  }
});

router.delete('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.id;
    const password = String(req.body?.password || '');

    const user = await prisma.user.findUnique({ where: { id: meId } });
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Incorrect password confirmation.' });
      return;
    }

    await prisma.user.delete({ where: { id: meId } });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete account.' });
  }
});

export default router;
