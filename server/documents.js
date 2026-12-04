import { Router } from 'express';
import path from 'node:path';
import multer from 'multer';
import { PDFParse } from 'pdf-parse';
import { prisma } from './db.js';

const router = Router();
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_TEXT_LENGTH = 250000;
const MAX_PDF_PAGES = 200;
const allowedExtensions = new Set(['.pdf', '.txt', '.md']);

class UploadError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function cleanFilename(value) {
  const basename = path.basename(String(value).replace(/\\/g, '/'));
  return Array.from(basename.replace(/[\u0000-\u001f\u007f]/g, '').trim())
    .slice(0, 200).join('') || 'Untitled document';
}

export async function requireLogin(req, res, next) {
  if (!Number.isInteger(req.session?.userId)) {
    return res.status(401).json({ error: 'Please log in to continue.' });
  }

  const user = await prisma.user.findUnique({
    where: { id: req.session.userId },
    select: { id: true },
  });

  if (!user) {
    return res.status(401).json({ error: 'Please log in to continue.' });
  }

  next();
}

const upload = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8',
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
    fields: 0,
    parts: 2,
    fieldNameSize: 50,
  },
  fileFilter(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!allowedExtensions.has(extension)) {
      return callback(new UploadError('Choose a PDF, TXT or Markdown file.', 415));
    }
    callback(null, true);
  },
}).single('file');

function receiveUpload(req, res, next) {
  upload(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return next(new UploadError('The file is too large. Maximum size is 5 MB.', 413));
      }
      return next(new UploadError('Upload one file using the document file picker.'));
    }
    if (error) {
      return next(error instanceof UploadError
        ? error
        : new UploadError('Could not read the upload. Please choose the file again.'));
    }
    next();
  });
}

async function extractText(file) {
  const extension = path.extname(file.originalname).toLowerCase();
  const prefix = file.buffer.subarray(0, 1024).toString('utf8').trimStart();
  const hasPdfHeader = /^%PDF-\d\.\d(?:\r|\n|$)/.test(prefix);
  let text;

  if (extension === '.pdf') {
    if (!hasPdfHeader) {
      throw new UploadError('This does not look like a valid PDF. Try another file.');
    }

    let parser;
    try {
      parser = new PDFParse({
        data: new Uint8Array(file.buffer),
        isEvalSupported: false,
      });
      const info = await parser.getInfo();
      if (info.total > MAX_PDF_PAGES) {
        throw new UploadError('Choose a PDF with 200 pages or fewer.', 413);
      }
      const result = await parser.getText();
      text = result.pages.map((page) => page.text).join('\n\n');
    } catch (error) {
      if (error instanceof UploadError) throw error;
      if (error.name === 'PasswordException') {
        throw new UploadError('Use a PDF without password protection.');
      }
      throw new UploadError('Could not read this PDF. Try a text-based PDF or a TXT file.');
    } finally {
      if (parser) await parser.destroy().catch(() => {});
    }
  } else {
    if (hasPdfHeader) {
      throw new UploadError('Save PDF documents with the .pdf extension.', 415);
    }
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(file.buffer);
    } catch {
      throw new UploadError('Save your TXT or Markdown file as UTF-8 text.');
    }
    if (text.includes('\u0000')) {
      throw new UploadError('This is not a readable text file. Choose a PDF, TXT or Markdown file.');
    }
  }

  text = text.replace(/\u0000/g, '').trim();
  if (!text) {
    throw new UploadError('No readable text was found. Scanned PDFs need text recognition first.', 422);
  }
  if (text.length > MAX_TEXT_LENGTH) {
    throw new UploadError('This document contains too much text. Choose a shorter document (250,000 characters maximum).', 413);
  }

  return text;
}

router.post('/upload', requireLogin, receiveUpload, async (req, res) => {
  if (!req.file || req.file.size === 0) {
    throw new UploadError('Choose a document containing some text.');
  }

  const content = await extractText(req.file);
  const document = await prisma.document.create({
    data: {
      title: cleanFilename(req.file.originalname),
      content,
      userId: req.session.userId,
    },
    select: { id: true, title: true, createdAt: true },
  });

  res.status(201).json({ ...document, chars: content.length });
});

router.get('/documents', requireLogin, async (req, res) => {
  const documents = await prisma.document.findMany({
    where: { userId: req.session.userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { id: true, title: true, createdAt: true },
  });
  res.json({ documents });
});

router.get('/documents/:id', requireLogin, async (req, res) => {
  const id = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id) || id > 2147483647) {
    return res.status(400).json({ error: 'Invalid document ID.' });
  }

  const document = await prisma.document.findFirst({
    where: { id, userId: req.session.userId },
    select: { id: true, title: true, content: true, createdAt: true },
  });
  if (!document) {
    return res.status(404).json({ error: 'Document not found.' });
  }

  res.json({ document: { ...document, chars: document.content.length } });
});

router.use((error, req, res, next) => {
  if (error instanceof UploadError) {
    return res.status(error.status).json({ error: error.message });
  }
  next(error);
});

export default router;
