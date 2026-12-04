import session from 'express-session';

const DEFAULT_TTL = 24 * 60 * 60 * 1000;

function expiration(data) {
  const value = data.cookie?.expires ? new Date(data.cookie.expires) : new Date(Date.now() + DEFAULT_TTL);
  if (!Number.isFinite(value.getTime())) throw new Error('Invalid session expiration');
  return value;
}

// This store uses single SQL statements, which work with PrismaNeonHTTP.
// Session rows are separate from the course's User/Document/Message tables.
export class NeonSessionStore extends session.Store {
  constructor(prisma) {
    super();
    this.prisma = prisma;
    this.nextCleanup = 0;
  }

  get(sid, callback) {
    this.prisma.$queryRaw`
      SELECT "data" FROM "DocChatSession"
      WHERE "sid" = ${sid} AND "expiresAt" > CURRENT_TIMESTAMP
    `.then((rows) => callback(null, rows[0]?.data ?? null), callback);
  }

  set(sid, data, callback = () => {}) {
    Promise.resolve().then(async () => {
      const expiresAt = expiration(data);
      const serialized = JSON.stringify(data);
      await this.prisma.$executeRaw`
        INSERT INTO "DocChatSession" ("sid", "data", "expiresAt")
        VALUES (${sid}, ${serialized}::jsonb, ${expiresAt})
        ON CONFLICT ("sid") DO UPDATE
        SET "data" = EXCLUDED."data", "expiresAt" = EXCLUDED."expiresAt"
      `;
      await this.cleanupExpired();
    }).then(() => callback(null), callback);
  }

  touch(sid, data, callback = () => {}) {
    Promise.resolve().then(async () => {
      const expiresAt = expiration(data);
      const serialized = JSON.stringify(data);
      await this.prisma.$executeRaw`
        UPDATE "DocChatSession"
        SET "data" = ${serialized}::jsonb, "expiresAt" = ${expiresAt}
        WHERE "sid" = ${sid} AND "expiresAt" > CURRENT_TIMESTAMP
      `;
    }).then(() => callback(null), callback);
  }

  destroy(sid, callback = () => {}) {
    this.prisma.$executeRaw`
      DELETE FROM "DocChatSession" WHERE "sid" = ${sid}
    `.then(() => callback(null), callback);
  }

  async cleanupExpired() {
    if (Date.now() < this.nextCleanup) return;
    this.nextCleanup = Date.now() + 10 * 60 * 1000;
    try {
      await this.prisma.$executeRaw`
        DELETE FROM "DocChatSession" WHERE "expiresAt" <= CURRENT_TIMESTAMP
      `;
    } catch (error) {
      // A cleanup failure must not turn an already saved login into a failure.
      console.error('Session cleanup failed:', error.code || error.name);
    }
  }
}

export async function createSessionStore(prisma) {
  // Additive, idempotent setup: does not reset or migrate existing course data.
  await prisma.$executeRaw`
    CREATE TABLE IF NOT EXISTS "DocChatSession" (
      "sid" TEXT PRIMARY KEY,
      "data" JSONB NOT NULL,
      "expiresAt" TIMESTAMPTZ NOT NULL
    )
  `;
  await prisma.$executeRaw`
    CREATE INDEX IF NOT EXISTS "DocChatSession_expiresAt_idx"
    ON "DocChatSession" ("expiresAt")
  `;
  return new NeonSessionStore(prisma);
}
