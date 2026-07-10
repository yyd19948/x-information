const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { getFilteredTweets } = require('./src/services/sources');
const { getCategories } = require('./src/services/classifier');
const { translateOne } = require('./src/services/translate');
const { getStatus } = require('./src/services/x-session');
const { isConfigured: isLlmConfigured } = require('./src/services/llm-scorer');
const { fetchTweetReplies } = require('./src/services/x-for-you');

loadEnv(path.join(__dirname, '.env'));

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'src', 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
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
  const pathname = new URL(req.url, `http://localhost:${PORT}`).pathname;
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

async function handleApi(res, pathname, query, req) {
  if (pathname === '/api/categories') {
    sendJson(res, 200, { categories: getCategories() });
    return;
  }

  if (pathname === '/api/status') {
    sendJson(res, 200, {
      source: 'feeds',
      feeds: ['Hacker News', 'Reddit', 'Google News', 'X'],
      pollIntervalSec: parseInt(process.env.POLL_INTERVAL_SEC, 10) || 60,
      fetchLimit: parseInt(process.env.FETCH_LIMIT, 10) || 100,
      llmConfigured: isLlmConfigured(),
      ...getStatus(),
    });
    return;
  }

  if (pathname === '/api/translate') {
    try {
      const text = query.get('text') || '';
      if (!text.trim()) {
        sendJson(res, 400, { error: 'text required' });
        return;
      }
      const result = await translateOne(text);
      if (!result) {
        sendJson(res, 200, { textZh: null, skipped: true });
        return;
      }
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
    return;
  }

  if (pathname === '/api/replies') {
    try {
      const id = query.get('id') || '';
      const replies = await fetchTweetReplies(id);
      sendJson(res, 200, { replies });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
    return;
  }

  if (pathname === '/api/tweets') {
    try {
      const q = query.get('q') || '';
      const minScore = parseInt(query.get('minScore'), 10) || parseInt(process.env.MIN_SCORE, 10) || 30;
      const limit = parseInt(query.get('limit'), 10) || parseInt(process.env.FETCH_LIMIT, 10) || 200;
      const category = query.get('category') || 'all';

      const result = await getFilteredTweets({ query: q, limit });
      let tweets = result.tweets;
      if (category !== 'all') {
        tweets = tweets.filter((t) => t.category.id === category);
      }

      sendJson(res, 200, {
        tweets,
        meta: {
          source: result.source,
          feeds: result.feeds,
          breakdown: result.breakdown,
          rawTotal: result.rawTotal,
          scoredTotal: result.scoredTotal,
          llmScoring: result.llmScoring,
          llmConfigured: result.llmConfigured,
          llmError: result.llmError,
          updatedAt: new Date().toISOString(),
          pollIntervalSec: parseInt(process.env.POLL_INTERVAL_SEC, 10) || 60,
          maxAgeHours: result.maxAgeHours,
          ...getStatus(),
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
    await handleApi(res, url.pathname, url.searchParams, req);
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, () => {
  const xStatus = getStatus();
  console.log(`\n  信息过滤器已启动: http://localhost:${PORT}`);
  console.log('  数据源: Hacker News + Reddit + Google News + X');
  if (xStatus.xMode === 'foryou' && xStatus.xLoggedIn) {
    console.log('  X 模式: 为你推荐（已登录）\n');
  } else if (xStatus.xMode === 'foryou') {
    console.log('  X 模式: 为你推荐（未登录，请在页面配置 Cookie）\n');
  } else {
    console.log('  X 模式: 关键词发现\n');
  }
});
