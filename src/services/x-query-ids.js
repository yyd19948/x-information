const https = require('https');
const fs = require('fs');
const path = require('path');

const CACHE_FILE = path.join(__dirname, '..', '..', 'x-query-ids.local.json');
const CACHE_TTL = 24 * 60 * 60 * 1000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const FALLBACK = {
  HomeTimeline: 'edseUwk9sP5Phz__9TIRnA',
  HomeLatestTimeline: '9zyydSchl0D8K5k6P5bTWA',
};
const TARGET_OPERATIONS = new Set(['HomeTimeline', 'HomeLatestTimeline', 'TweetDetail']);

function httpsGet(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': UA }, timeout: 25000 }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        if (res.statusCode >= 400) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        resolve(data);
      });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
  });
}

function readCache() {
  try {
    if (!fs.existsSync(CACHE_FILE)) return null;
    const data = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    if (Date.now() - data.ts > CACHE_TTL) return null;
    return data.ids || null;
  } catch {
    return null;
  }
}

function writeCache(ids) {
  try {
    fs.writeFileSync(CACHE_FILE, JSON.stringify({ ts: Date.now(), ids }, null, 2));
  } catch {
    /* ignore */
  }
}

function extractIdsFromJs(js) {
  const ids = {};
  const patterns = [
    /queryId:"([^"]+)",operationName:"([^"]+)"/g,
    /operationName:"([^"]+)",queryId:"([^"]+)"/g,
    /queryId:\s*"([^"]+)"\s*,\s*operationName:\s*"([^"]+)"/g,
    /operationName:\s*"([^"]+)"\s*,\s*queryId:\s*"([^"]+)"/g,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(js))) {
      const a = m[1];
      const b = m[2];
      if (TARGET_OPERATIONS.has(a)) ids[a] = b;
      if (TARGET_OPERATIONS.has(b)) ids[b] = a;
    }
  }
  return ids;
}

async function discoverQueryIds() {
  const html = await httpsGet('https://x.com/');
  const bundleUrls = [...new Set(
    [...html.matchAll(/https:\/\/abs\.twimg\.com\/responsive-web\/client-web\/[^"']+\.js/g)].map((m) => m[0])
  )].slice(0, 10);

  const ids = {};
  for (const url of bundleUrls) {
    try {
      const js = await httpsGet(url);
      Object.assign(ids, extractIdsFromJs(js));
    } catch {
      /* skip bundle */
    }
  }
  return ids;
}

async function getQueryId(operationName) {
  let ids = readCache();
  if (!ids?.[operationName]) {
    try {
      ids = { ...FALLBACK, ...(await discoverQueryIds()) };
      if (ids[operationName]) writeCache(ids);
    } catch {
      ids = { ...FALLBACK };
    }
  }
  return ids[operationName] || FALLBACK[operationName];
}

async function refreshQueryIds() {
  const ids = { ...FALLBACK, ...(await discoverQueryIds()) };
  writeCache(ids);
  return ids;
}

module.exports = { getQueryId, refreshQueryIds, FALLBACK };
