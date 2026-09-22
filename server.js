// Standalone Production Server for Cisum Music
// Runs on Render, Railway, Fly.io, VPS, Docker, or local Node.js

import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import apiHandler from './api/index.js';
import streamHandler from './api/stream.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = process.env.PORT || 3000;

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.js': 'text/javascript; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  // 1a. Route audio stream requests (must be before generic /api)
  if (pathname.startsWith('/api/stream')) {
    return streamHandler(req, res);
  }

  // 1b. Route API requests to api/index.js
  if (pathname.startsWith('/api')) {
    return apiHandler(req, res);
  }

  // 2. Serve static files from dist/
  let filePath = path.join(DIST_DIR, pathname === '/' ? 'index.html' : pathname);

  fs.stat(filePath, (err, stats) => {
    if (!err && stats.isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      fs.createReadStream(filePath).pipe(res);
    } else {
      // SPA Fallback: serve index.html for client-side routing
      const indexPath = path.join(DIST_DIR, 'index.html');
      fs.readFile(indexPath, (readErr, content) => {
        if (readErr) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
          res.end('Vui lòng chạy "npm run build" trước khi khởi động server.');
        } else {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
          res.end(content);
        }
      });
    }
  });
});

export function startServer(port = PORT) {
  return new Promise((resolve, reject) => {
    const srv = server.listen(port, '0.0.0.0', () => {
      console.log(`🎵 Cisum Music Server đang chạy tại http://localhost:${port}`);
      resolve(srv);
    });
    srv.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.log(`ℹ️ Cổng ${port} đã có tiến trình chạy, tái sử dụng kết nối.`);
        resolve(server);
      } else {
        reject(err);
      }
    });
  });
}

// Tự động chạy CHỈ KHI gọi trực tiếp qua node server.js
const isDirectRun = process.argv[1] && (path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url)));
if (isDirectRun) {
  startServer(PORT);
}

export default server;
