import 'dotenv/config';
import http from 'http';
import path from 'path';
import fs from 'fs';
import express, { type Request, type Response, type NextFunction } from 'express';
import { initDatabasePragmas } from './server/prisma.ts';
import { seedDatabaseIfEmpty } from './server/seed.ts';
import { initSocketServer } from './server/socket.ts';
import { imageUpload, serveUploadedFile } from './server/uploads.ts';
import { requireAuth, type AuthenticatedRequest } from './server/auth.ts';
import authRoutes from './server/routes/auth.ts';
import userRoutes from './server/routes/users.ts';
import postRoutes from './server/routes/posts.ts';
import messageRoutes from './server/routes/messages.ts';
import notificationRoutes from './server/routes/notifications.ts';
import adminRoutes from './server/routes/admin.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  await initDatabasePragmas();
  await seedDatabaseIfEmpty();

  const app = express();
  app.set('trust proxy', 1);

  // Basic security headers (iframe-compatible)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Local image upload & confined static serving
  app.get('/uploads/:filename', serveUploadedFile);

  app.post(
    '/api/uploads',
    requireAuth,
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      imageUpload.single('image')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err.message || 'Image upload failed.' });
          return;
        }
        next();
      });
    },
    (req: AuthenticatedRequest, res: Response) => {
      if (!req.file) {
        res.status(400).json({ error: 'No image file uploaded.' });
        return;
      }
      res.status(201).json({ url: `/uploads/${req.file.filename}` });
    }
  );

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'ConnectHub' });
  });

  // Domain REST APIs
  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/posts', postRoutes);
  app.use('/api/messages', messageRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/admin', adminRoutes);

  // 404 for unknown API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Unified HTTP + Socket.IO server
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  // Error boundary middleware
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[ConnectHub Server Error]', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[ConnectHub] Full-stack server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[ConnectHub] Failed to start server:', err);
  process.exit(1);
});
