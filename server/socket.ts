import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { verifyAuthToken } from './auth.ts';
import { prisma } from './prisma.ts';

let ioInstance: SocketIOServer | null = null;
const onlineSockets = new Map<string, Set<string>>();

export function getOnlineUserIds(): string[] {
  return Array.from(onlineSockets.keys());
}

export function isUserOnline(userId: string): boolean {
  const set = onlineSockets.get(userId);
  return Boolean(set && set.size > 0);
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: {
      origin: (origin, callback) => {
        // Same-origin or local development
        if (!origin) return callback(null, true);
        callback(null, origin);
      },
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    const token =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : null;
    if (!token) {
      return next(new Error('Authentication required'));
    }
    const payload = verifyAuthToken(token);
    if (!payload) {
      return next(new Error('Invalid session token'));
    }
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, isSuspended: true, showOnlineStatus: true },
    });
    if (!user || user.isSuspended) {
      return next(new Error('Account unavailable'));
    }
    socket.data.userId = user.id;
    socket.data.showOnlineStatus = user.showOnlineStatus;
    next();
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string;
    const showOnline = socket.data.showOnlineStatus as boolean;

    socket.join(`user:${userId}`);

    if (showOnline) {
      if (!onlineSockets.has(userId)) {
        onlineSockets.set(userId, new Set());
      }
      onlineSockets.get(userId)!.add(socket.id);
      io.emit('presence:update', { onlineUserIds: getOnlineUserIds() });
    } else {
      socket.emit('presence:update', { onlineUserIds: getOnlineUserIds() });
    }

    socket.on('typing:start', (payload: { toUserId?: string }) => {
      if (payload?.toUserId && typeof payload.toUserId === 'string') {
        io.to(`user:${payload.toUserId}`).emit('typing:start', { fromUserId: userId });
      }
    });

    socket.on('typing:stop', (payload: { toUserId?: string }) => {
      if (payload?.toUserId && typeof payload.toUserId === 'string') {
        io.to(`user:${payload.toUserId}`).emit('typing:stop', { fromUserId: userId });
      }
    });

    socket.on(
      'message:send',
      async (
        payload: { receiverId?: string; content?: string },
        ack?: (res: { ok: boolean; message?: unknown; error?: string }) => void
      ) => {
        try {
          const receiverId = typeof payload?.receiverId === 'string' ? payload.receiverId : '';
          const content = typeof payload?.content === 'string' ? payload.content.trim() : '';

          if (!receiverId || !content || content.length > 2000) {
            ack?.({ ok: false, error: 'Message content is required (max 2000 chars).' });
            return;
          }
          if (receiverId === userId) {
            ack?.({ ok: false, error: 'Cannot message yourself.' });
            return;
          }

          const receiver = await prisma.user.findUnique({
            where: { id: receiverId },
            select: { id: true, allowMessagesFrom: true, isSuspended: true },
          });
          if (!receiver || receiver.isSuspended) {
            ack?.({ ok: false, error: 'Recipient not available.' });
            return;
          }

          if (receiver.allowMessagesFrom === 'FOLLOWING') {
            const follows = await prisma.follow.findUnique({
              where: {
                followerId_followingId: { followerId: receiver.id, followingId: userId },
              },
            });
            if (!follows) {
              ack?.({ ok: false, error: 'This user only accepts messages from people they follow.' });
              return;
            }
          }

          const created = await prisma.message.create({
            data: { senderId: userId, receiverId, content },
            include: {
              sender: {
                select: { id: true, username: true, fullName: true, avatarUrl: true },
              },
              receiver: {
                select: { id: true, username: true, fullName: true, avatarUrl: true },
              },
            },
          });

          const notification = await prisma.notification.create({
            data: {
              userId: receiverId,
              actorId: userId,
              type: 'MESSAGE',
              message: `sent you a message: "${content.slice(0, 60)}${content.length > 60 ? '...' : ''}"`,
            },
            include: {
              actor: {
                select: { id: true, username: true, fullName: true, avatarUrl: true },
              },
            },
          });

          io.to(`user:${receiverId}`).emit('message:new', created);
          io.to(`user:${userId}`).emit('message:new', created);
          io.to(`user:${receiverId}`).emit('notification:new', notification);

          ack?.({ ok: true, message: created });
        } catch {
          ack?.({ ok: false, error: 'Failed to send message.' });
        }
      }
    );

    socket.on('disconnect', () => {
      const set = onlineSockets.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          onlineSockets.delete(userId);
        }
        io.emit('presence:update', { onlineUserIds: getOnlineUserIds() });
      }
    });
  });

  ioInstance = io;
  return io;
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit(event, payload);
}
