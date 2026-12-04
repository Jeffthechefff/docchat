import { PrismaClient } from '@prisma/client';
import { PrismaNeonHTTP } from '@prisma/adapter-neon';

if (!process.env.DATABASE_URL) {
  throw new Error(
    'DATABASE_URL is missing. Start Node with --env-file=.env.'
  );
}

const adapter = new PrismaNeonHTTP(process.env.DATABASE_URL, {});

export const prisma = new PrismaClient({ adapter });