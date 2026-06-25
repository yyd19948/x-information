const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { getFilteredTweets } = require('./src/services/twitter');
const { getCategories } = require('./src/services/classifier');

loadEnv(path.join(__dirname, '.env'));

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'src', 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Pragma': 'no-cache',
  });
  res.end(body);
}

function serveStatic(req, res) {
  let filePath = path.join(PUBLIC_DIR, req.url === '/' ? 'index.html' : req.url);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (req.url !== '/' && !path.extname(req.url)) {
        fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, html) => {
          if (e2) {
            sendJson(res, 404, { error: 'Not found' });
            return;
          }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(html);
        });
        return;
      }
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

async function handleApi(req, res, pathname, query) {
  if (pathname === '/api/categories') {
    sendJson(res, 200, { categories: getCategories() });
    return;
  }

  if (pathname === '/api/status') {
    sendJson(res, 200, {
      hasApiKey: Boolean(process.env.X_BEARER_TOKEN),
      pollIntervalSec: parseInt(process.env.POLL_INTERVAL_SEC, 10) || 60,
    });
    return;
  }

  if (pathname === '/api/tweets') {
    try {
      const q = query.get('q') || process.env.DEFAULT_QUERY || '';
      const limit = parseInt(query.get('limit'), 10) || parseInt(process.env.FETCH_LIMIT, 10) || 100;
      const minScore = parseInt(query.get('minScore'), 10) || parseInt(process.env.MIN_SCORE, 10) || 45;
      const category = query.get('category') || 'all';
      const sinceId = query.get('since_id') || null;
      const bearerToken = process.env.X_BEARER_TOKEN;

      const result = await getFilteredTweets({ query: q, limit, minScore, bearerToken, sinceId });
      let tweets = result.tweets;
      if (category !== 'all') {
        tweets = tweets.filter((t) => t.category.id === category);
      }

      sendJson(res, 200, {
        tweets,
        meta: {
          source: result.source,
          updatedAt: new Date().toISOString(),
          hasApiKey: Boolean(bearerToken),
          pollIntervalSec: parseInt(process.env.POLL_INTERVAL_SEC, 10) || 60,
          newCount: tweets.length,
          incremental: result.incremental,
        },
      });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
    return;
  }

  sendJson(res, 404, { error: 'API not found' });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (url.pathname.startsWith('/api/')) {
    await handleApi(req, res, url.pathname, url.searchParams);
    return;
  }

  serveStatic(req, res);
});

server.listen(PORT, () => {
  const hasToken = Boolean(process.env.X_BEARER_TOKEN);
  console.log(`\n  X 信息过滤器已启动: http://localhost:${PORT}`);
  console.log(`  数据源: ${hasToken ? 'X API v2' : '演示数据 (配置 X_BEARER_TOKEN 可接入真实数据)'}\n`);
});
