'use strict';

/**
 * PaperSplit 本地静态服务
 * 只依赖 Node.js 内置模块，用于在飞牛 fnOS 上托管前端静态文件。
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.PORT || process.argv[2] || '7801', 10);
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = path.resolve(process.env.SITE_ROOT || path.join(__dirname, 'site'));
const INDEX = path.join(ROOT, 'index.html');

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.map': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.webp': 'image/webp',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.txt': 'text/plain; charset=utf-8',
    '.pdf': 'application/pdf'
};

function sendText(res, code, text) {
    res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(text);
}

function sendFile(res, filePath, isIndex) {
    const ext = path.extname(filePath).toLowerCase();
    const stat = fs.statSync(filePath);
    const headers = {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
        'X-Content-Type-Options': 'nosniff'
    };
    // 带 hash 的静态资源长缓存，入口页不缓存
    headers['Cache-Control'] = isIndex ? 'no-cache' : 'public, max-age=604800';

    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer((req, res) => {
    if (!req.url) return sendText(res, 400, 'Bad Request');
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Method Not Allowed');

    let urlPath = req.url.split('?')[0].split('#')[0];
    try {
        urlPath = decodeURIComponent(urlPath);
    } catch (e) {
        return sendText(res, 400, 'Bad Request');
    }

    // 健康检查
    if (urlPath === '/healthz') return sendText(res, 200, 'ok');

    if (urlPath.endsWith('/')) urlPath += 'index.html';

    const target = path.resolve(path.join(ROOT, path.normalize(urlPath)));

    // 目录穿越防护
    if (target !== ROOT && !target.startsWith(ROOT + path.sep)) {
        return sendText(res, 403, 'Forbidden');
    }

    fs.stat(target, (err, stat) => {
        if (!err && stat.isFile()) {
            return sendFile(res, target, false);
        }
        if (!err && stat.isDirectory()) {
            const idx = path.join(target, 'index.html');
            if (fs.existsSync(idx)) return sendFile(res, idx, true);
        }
        // 单页应用回退
        if (fs.existsSync(INDEX)) return sendFile(res, INDEX, true);
        return sendText(res, 404, 'Not Found');
    });
});

server.on('error', (e) => {
    console.error('[PaperSplit] server error:', e && e.message ? e.message : e);
    process.exit(1);
});

server.listen(PORT, HOST, () => {
    console.log('[PaperSplit] serving ' + ROOT + ' on http://' + HOST + ':' + PORT);
});
