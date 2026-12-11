import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const MEDIA_MIME_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.ogv': 'video/ogg',
  '.vtt': 'text/vtt; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function mediaRangeSupportPlugin(): Plugin {
  const publicDir = path.resolve(import.meta.dirname, 'public');

  const middleware = (req: any, res: any, next: () => void) => {
    const rawUrl: string = req.url || '';
    const pathname = decodeURIComponent(rawUrl.split('?')[0]);
    if (!pathname.startsWith('/media/')) {
      return next();
    }

    const resolvedPath = path.resolve(publicDir, `.${pathname}`);
    if (!resolvedPath.startsWith(path.join(publicDir, 'media') + path.sep)) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }

    if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
      return next();
    }

    const stat = fs.statSync(resolvedPath);
    const totalSize = stat.size;
    const ext = path.extname(resolvedPath).toLowerCase();
    const contentType = MEDIA_MIME_TYPES[ext] || 'application/octet-stream';
    const rangeHeader = req.headers?.range as string | undefined;

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-cache');

    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match) {
        res.statusCode = 416;
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        res.end();
        return;
      }

      const startStr = match[1];
      const endStr = match[2];
      let start = startStr ? Number.parseInt(startStr, 10) : 0;
      let end = endStr ? Number.parseInt(endStr, 10) : totalSize - 1;

      if (!startStr && endStr) {
        const suffixLength = Number.parseInt(endStr, 10);
        start = Math.max(0, totalSize - suffixLength);
        end = totalSize - 1;
      }

      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
        res.statusCode = 416;
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        res.end();
        return;
      }

      end = Math.min(end, totalSize - 1);
      const chunkSize = end - start + 1;

      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(chunkSize));

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      fs.createReadStream(resolvedPath, { start, end }).pipe(res);
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Length', String(totalSize));

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    fs.createReadStream(resolvedPath).pipe(res);
  };

  return {
    name: 'carebridge-media-range-support',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.stack.unshift({ route: '', handle: middleware });
    },
    configurePreviewServer(server) {
      server.middlewares.stack.unshift({ route: '', handle: middleware });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), mediaRangeSupportPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
});
