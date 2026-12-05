import express from 'express';
import session from 'express-session';
import bcrypt from 'bcrypt';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { prisma } from './db.js';
import documentsRouter from './documents.js';
import chatRouter from './chat.js';
import { createSessionStore } from './session-store.js';

const app = express();
const port = process.env.PORT || 3000;
const IS_PRODUCTION = process.env.APP_ENV === 'production';
const REGISTRATION_OPEN = !IS_PRODUCTION || process.env.ALLOW_REGISTRATION === 'true';
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client/dist');
const clientIndex = path.join(clientDist, 'index.html');

if (!process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET is missing from server/.env.');
}

if (IS_PRODUCTION && !existsSync(clientIndex)) {
  throw new Error('The frontend build is missing. Run npm run build from the project root before starting production.');
}

app.disable('x-powered-by');
if (IS_PRODUCTION) app.set('trust proxy', 1);

const sessionStore = await createSessionStore(prisma);

app.use(express.json());

app.use(session({
  name: 'docchat.sid',
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: sessionStore,
  rolling: true,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: 'auto',
    maxAge: 24 * 60 * 60 * 1000,
  },
}));

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function startSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);

      req.session.userId = userId;
      req.session.save((error) => {
        if (error) return reject(error);
        resolve();
      });
    });
  });
}

app.get('/api/health', async (req, res) => {
  try {
    await prisma.user.count();

    res.json({
      status: 'ok',
      message: 'Server is alive',
      database: 'connected',
    });
  } catch (error) {
    console.error('Database connection failed:', error.message);
    res.status(503).json({
      status: 'error',
      message: 'Database connection failed',
    });
  }
});

app.post('/api/register', async (req, res) => {
  if (!REGISTRATION_OPEN) {
    return res.status(403).json({
      error: 'Sign-up is disabled on this educational demo. Please use an existing account.',
    });
  }
  const { name: rawName, email: rawEmail, password } = req.body ?? {};
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  const email = normalizeEmail(rawEmail);

  if (!name || name.length > 80) {
    return res.status(400).json({
      error: 'Enter a name between 1 and 80 characters.',
    });
  }

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }

  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({
      error: 'Your password must contain at least 6 characters.',
    });
  }

  if (Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ error: 'Your password is too long.' });
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { name, email, password: hash },
    });

    await startSession(req, user.id);
    res.status(201).json(publicUser(user));
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Email already in use.' });
    }
    throw error;
  }
});

app.post('/api/login', async (req, res) => {
  const { email: rawEmail, password } = req.body ?? {};
  const email = normalizeEmail(rawEmail);

  if (!email || email.length > 254 ||
      typeof password !== 'string' || !password ||
      Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ error: 'Enter your email and password.' });
  }

  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  await startSession(req, user.id);
  res.json(publicUser(user));
});

app.get('/api/me', async (req, res) => {
  if (!req.session.userId) {
    return res.json({ user: null, registrationOpen: REGISTRATION_OPEN });
  }

  const user = await prisma.user.findUnique({
    where: { id: req.session.userId },
    select: { id: true, name: true, email: true },
  });

  res.json({ user, registrationOpen: REGISTRATION_OPEN });
});

app.post('/api/logout', (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('docchat.sid', { path: '/' });
    res.json({ ok: true });
  });
});

app.use('/api', documentsRouter);
app.use('/api', chatRouter);

// API mistakes must return JSON rather than the React HTML page.
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

if (existsSync(clientIndex)) {
  app.use(express.static(clientDist, { index: false }));
  app.get('/{*page}', (req, res) => {
    if (path.extname(req.path) || !req.accepts('html')) {
      return res.status(404).send('Not found.');
    }
    res.sendFile(clientIndex);
  });
} else {
  app.get('/', (req, res) => {
    res.status(503).send('Frontend not built yet. During development, open the Local URL printed by Vite.');
  });
}

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  console.error('Request failed:', error.code || error.name);
  const status = error.status === 400 ? 400 : 500;

  res.status(status).json({
    error: status === 400
      ? 'Invalid request body.'
      : 'Server error. Please try again.',
  });
});

app.listen(port, (error) => {
  if (error) {
    console.error('Could not start server:', error.message);
    process.exitCode = 1;
    return;
  }
  console.log('Server running on http://localhost:' + port);
});

