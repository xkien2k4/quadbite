import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import publicRoutes from './src/server/routes/public.ts';
import adminRoutes from './src/server/routes/admin.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Serve generated images & uploaded files reliably in dev & prod
  app.use('/src/assets', express.static(path.resolve(process.cwd(), 'src/assets')));
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'public/uploads')));
  app.use('/assets', express.static(path.resolve(process.cwd(), 'public/assets')));

  // REST API routes
  app.use('/api', publicRoutes);
  app.use('/api/admin', adminRoutes);

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'QuadBite API' });
  });

  // Fallback for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint không tồn tại.' });
  });

  // Global error handler (malformed JSON, oversized payload, unhandled exceptions)
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      return next(err);
    }
    const e = err as { type?: string; status?: number; message?: string };
    if (e?.type === 'entity.parse.failed' || (err instanceof SyntaxError && 'body' in err)) {
      return res.status(400).json({ error: 'Dữ liệu JSON gửi lên không đúng định dạng.' });
    }
    if (e?.type === 'entity.too.large' || e?.status === 413) {
      return res.status(413).json({ error: 'Dung lượng dữ liệu gửi lên vượt quá giới hạn cho phép (10MB).' });
    }
    console.error('[QuadBite] Unhandled server error:', err);
    if (req.path.startsWith('/api')) {
      return res.status(e?.status && e.status >= 400 && e.status < 600 ? e.status : 500).json({
        error: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.',
      });
    }
    res.status(500).send('Internal Server Error');
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[QuadBite] Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start QuadBite server:', err);
  process.exit(1);
});
