import { PrismaClient } from '@prisma/client';
import path from 'path';

const defaultDbPath = `file:${path.resolve(process.cwd(), 'prisma/connecthub.db')}`;

export const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL || defaultDbPath,
    },
  },
});

export async function initDatabasePragmas(): Promise<void> {
  try {
    await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
    await prisma.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
  } catch {
    // Non-fatal pragma initialization
  }
}
