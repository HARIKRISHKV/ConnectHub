import { Router } from 'express';
import crypto from 'crypto';
import { prisma } from '../prisma.ts';
import {
  hashPassword,
  verifyPassword,
  signAuthToken,
  requireAuth,
  type AuthenticatedRequest,
} from '../auth.ts';

const router = Router();

const USERNAME_RE = /^[a-zA-Z0-9_]{3,24}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function serializeUser(user: {
  id: string;
  username: string;
  email: string;
  fullName: string;
  headline: string;
  bio: string;
  location: string;
  website: string;
  avatarUrl: string;
  coverUrl: string;
  role: string;
  isPrivate: boolean;
  showOnlineStatus: boolean;
  allowMessagesFrom: string;
  createdAt: Date;
  _count?: { followers: number; following: number; posts: number };
}) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    headline: user.headline,
    bio: user.bio,
    location: user.location,
    website: user.website,
    avatarUrl: user.avatarUrl,
    coverUrl: user.coverUrl,
    role: user.role,
    isPrivate: user.isPrivate,
    showOnlineStatus: user.showOnlineStatus,
    allowMessagesFrom: user.allowMessagesFrom,
    createdAt: user.createdAt,
    followersCount: user._count?.followers ?? 0,
    followingCount: user._count?.following ?? 0,
    postsCount: user._count?.posts ?? 0,
  };
}

function timingSafeCompareText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

router.get('/admin-status', async (_req, res) => {
  try {
    const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const config = await prisma.adminConfig.findUnique({ where: { id: 'singleton' } });
    const adminExists = await prisma.user.count({ where: { role: 'ADMIN' } });
    res.json({
      envPasscodeConfigured,
      adminClaimed: Boolean(config?.adminPasscodeHash) || adminExists > 0,
    });
  } catch {
    res.status(500).json({ error: 'Failed to inspect administrator status.' });
  }
});

router.post('/register', async (req, res) => {
  try {
    const fullName = String(req.body?.fullName || '').trim();
    const username = String(req.body?.username || '').trim().toLowerCase();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const headline = String(req.body?.headline || '').trim().slice(0, 120);

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
      return;
    }
    if (!USERNAME_RE.test(username)) {
      res.status(400).json({ error: 'Username must be 3–24 characters using letters, numbers, or underscores.' });
      return;
    }
    if (!EMAIL_RE.test(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
      select: { email: true, username: true },
    });
    if (existing) {
      if (existing.email === email) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      res.status(409).json({ error: 'This username is already taken.' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const created = await prisma.user.create({
      data: {
        fullName,
        username,
        email,
        passwordHash,
        headline: headline || 'Member at ConnectHub',
        role: 'USER',
      },
      include: {
        _count: { select: { followers: true, following: true, posts: true } },
      },
    });

    // Follow first two seeded community members automatically so new users start with an active feed
    const starterPeers = await prisma.user.findMany({
      where: { username: { in: ['aarav_sharma', 'priya_nair'] } },
      select: { id: true },
    });
    for (const peer of starterPeers) {
      await prisma.follow
        .create({ data: { followerId: created.id, followingId: peer.id } })
        .catch(() => {});
    }

    const refreshed = await prisma.user.findUniqueOrThrow({
      where: { id: created.id },
      include: { _count: { select: { followers: true, following: true, posts: true } } },
    });

    const token = signAuthToken({ userId: refreshed.id, role: refreshed.role });
    res.status(201).json({ token, user: serializeUser(refreshed) });
  } catch {
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const identifier = String(req.body?.identifier || req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!identifier || !password) {
      res.status(400).json({ error: 'Email or username and password are required.' });
      return;
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
      include: {
        _count: { select: { followers: true, following: true, posts: true } },
      },
    });

    if (!user) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    if (user.isSuspended) {
      res.status(403).json({ error: 'This account has been suspended by an administrator.' });
      return;
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    const token = signAuthToken({ userId: user.id, role: user.role });
    res.json({ token, user: serializeUser(user) });
  } catch {
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// One-time first-run Admin Claim flow (locked once claimed or when ADMIN_PASSCODE env is configured)
router.post('/admin/claim', async (req, res) => {
  try {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      res.status(403).json({ error: 'Admin access is managed by server environment configuration.' });
      return;
    }

    const existingConfig = await prisma.adminConfig.findUnique({ where: { id: 'singleton' } });
    const existingAdminCount = await prisma.user.count({ where: { role: 'ADMIN' } });
    if (existingConfig?.adminPasscodeHash || existingAdminCount > 0) {
      res.status(403).json({ error: 'Administrator setup has already been completed.' });
      return;
    }

    const fullName = String(req.body?.fullName || 'Platform Administrator').trim();
    const username = String(req.body?.username || 'admin').trim().toLowerCase();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Admin name must be between 2 and 80 characters.' });
      return;
    }
    if (!USERNAME_RE.test(username)) {
      res.status(400).json({ error: 'Username must be 3–24 characters (letters, numbers, underscores).' });
      return;
    }
    if (!EMAIL_RE.test(email)) {
      res.status(400).json({ error: 'Please provide a valid admin email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Admin password must be at least 8 characters long.' });
      return;
    }

    const duplicate = await prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
    });
    if (duplicate) {
      res.status(409).json({ error: 'Email or username is already in use.' });
      return;
    }

    const passwordHash = await hashPassword(password);

    const adminUser = await prisma.$transaction(async (tx) => {
      const check = await tx.adminConfig.findUnique({ where: { id: 'singleton' } });
      if (check?.adminPasscodeHash) {
        throw new Error('ALREADY_CLAIMED');
      }
      const created = await tx.user.create({
        data: {
          fullName,
          username,
          email,
          passwordHash,
          headline: 'ConnectHub Administrator',
          bio: 'Platform moderator and system administrator.',
          role: 'ADMIN',
        },
        include: {
          _count: { select: { followers: true, following: true, posts: true } },
        },
      });
      await tx.adminConfig.upsert({
        where: { id: 'singleton' },
        create: {
          id: 'singleton',
          claimedByUserId: created.id,
          adminPasscodeHash: passwordHash,
        },
        update: {
          claimedByUserId: created.id,
          adminPasscodeHash: passwordHash,
        },
      });
      return created;
    });

    const token = signAuthToken({ userId: adminUser.id, role: adminUser.role });
    res.status(201).json({ token, user: serializeUser(adminUser) });
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_CLAIMED') {
      res.status(403).json({ error: 'Administrator setup has already been completed.' });
      return;
    }
    res.status(500).json({ error: 'Unable to complete administrator setup.' });
  }
});

// Admin passcode login (uses ADMIN_PASSCODE env override when set, otherwise claimed admin credentials)
router.post('/admin/login', async (req, res) => {
  try {
    const passcode = String(req.body?.passcode || '');
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (!passcode) {
      res.status(400).json({ error: 'Administrator passcode is required.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (envPasscode) {
      if (!timingSafeCompareText(passcode, envPasscode)) {
        res.status(401).json({ error: 'Invalid administrator passcode.' });
        return;
      }

      let adminUser = await prisma.user.findFirst({
        where: { role: 'ADMIN' },
        include: { _count: { select: { followers: true, following: true, posts: true } } },
      });

      if (!adminUser) {
        const hash = await hashPassword(envPasscode);
        adminUser = await prisma.user.create({
          data: {
            fullName: 'Platform Administrator',
            username: 'connecthub_admin',
            email: email && EMAIL_RE.test(email) ? email : 'admin@connecthub.edu',
            passwordHash: hash,
            headline: 'ConnectHub Administrator',
            role: 'ADMIN',
          },
          include: { _count: { select: { followers: true, following: true, posts: true } } },
        });
      }

      const token = signAuthToken({ userId: adminUser.id, role: adminUser.role });
      res.json({ token, user: serializeUser(adminUser) });
      return;
    }

    // Fallback: verify against claimed admin user in SQLite
    const adminUser = email
      ? await prisma.user.findFirst({
          where: { role: 'ADMIN', OR: [{ email }, { username: email }] },
          include: { _count: { select: { followers: true, following: true, posts: true } } },
        })
      : await prisma.user.findFirst({
          where: { role: 'ADMIN' },
          include: { _count: { select: { followers: true, following: true, posts: true } } },
        });

    if (!adminUser) {
      res.status(404).json({ error: 'No administrator configured yet. Complete first-run Admin Setup.' });
      return;
    }

    const valid = await verifyPassword(passcode, adminUser.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    const token = signAuthToken({ userId: adminUser.id, role: adminUser.role });
    res.json({ token, user: serializeUser(adminUser) });
  } catch {
    res.status(500).json({ error: 'Administrator login failed.' });
  }
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: {
        _count: { select: { followers: true, following: true, posts: true } },
      },
    });
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: serializeUser(user) });
  } catch {
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

export default router;
