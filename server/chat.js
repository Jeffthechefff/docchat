import { Router } from 'express';
import { prisma } from './db.js';
import { requireLogin } from './documents.js';
import { answerFromDocument, buildMessages, ChatError } from './ai.js';

const router = Router();
const pendingUsers = new Set();
const HISTORY_LIMIT = 100;

function parseId(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (!/^[1-9]\d*$/.test(String(value))) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id <= 2147483647 ? id : null;
}

router.get('/history', requireLogin, async (req, res) => {
  const documentId = parseId(req.query.documentId);
  if (!documentId) throw new ChatError('Invalid document ID.');

  const document = await prisma.document.findFirst({
    where: { id: documentId, userId: req.session.userId },
    select: { id: true },
  });
  if (!document) throw new ChatError('Document not found.', 404);

  const recent = await prisma.message.findMany({
    where: { userId: req.session.userId, documentId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: HISTORY_LIMIT + 1,
    select: { id: true, role: true, text: true, createdAt: true },
  });
  res.json({
    history: recent.slice(0, HISTORY_LIMIT).reverse(),
    hasEarlier: recent.length > HISTORY_LIMIT,
  });
});

router.post('/chat', requireLogin, async (req, res) => {
  const documentId = parseId(req.body?.documentId);
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!documentId) throw new ChatError('Select a valid document first.');
  if (!message || message.length > 2000) {
    throw new ChatError('Enter a question between 1 and 2,000 characters.');
  }

  const userId = req.session.userId;
  const document = await prisma.document.findFirst({
    where: { id: documentId, userId },
    select: { id: true, title: true, content: true },
  });
  if (!document) throw new ChatError('Document not found.', 404);
  if (pendingUsers.has(userId)) {
    throw new ChatError('Your previous question is still being answered. Please wait a moment.', 409);
  }

  pendingUsers.add(userId);
  try {
    const recent = await prisma.message.findMany({
      where: { userId, documentId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 6,
      select: { role: true, text: true },
    });
    const messages = buildMessages(document, recent.reverse(), message);
    const reply = await answerFromDocument(messages);

    // Tagged parameters keep user/model text out of SQL syntax. One INSERT is
    // atomic and works over Neon HTTP without an explicit transaction.
    // Prisma createMany starts a transaction, which this HTTP adapter rejects.
    await prisma.$executeRaw`
      INSERT INTO "Message" ("userId", "documentId", "role", "text")
      VALUES (${userId}, ${documentId}, 'user', ${message}),
             (${userId}, ${documentId}, 'bot', ${reply})
    `;
    res.json({ reply });
  } finally {
    pendingUsers.delete(userId);
  }
});

router.use((error, req, res, next) => {
  if (error instanceof ChatError) {
    return res.status(error.status).json({ error: error.message });
  }
  next(error);
});

export default router;
