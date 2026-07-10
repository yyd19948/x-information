const https = require('https');
const { createHash } = require('crypto');
const { scoreTweet } = require('./filter');
const { classify } = require('./classifier');
const { translateItems } = require('./translate');
const { fetchAllX, X_MAX_AGE_MS } = require('./x-feed');
const { fetchForYouX } = require('./x-for-you');
const { getXMode, isLoggedIn } = require('./x-session');
const { isConfigured: isLlmConfigured, scoreTweetsWithLlm } = require('./llm-scorer');

const UA = 'x-information-filter/1.0 (info aggregator; contact: github.com/yyd19948/x-information)';
const REDDIT_SUBS = ['technology', 'startups', 'stocks', 'investing', 'artificial', 'programming', 'MachineLearning', 'SaaS', 'wallstreetbets', 'Futurology', 'economics', 'worldnews'];
const NEWS_QUERIES = [
  'AI artificial intelligence technology',
  'startup funding venture',
  'stock market investing earnings',
  '科技 创业 人工智能',
  '股票 A股 财经',
  'crypto bitcoin fintech',
  'semiconductor chip NVIDIA',
];
const MAX_AGE_MS = 5 * 24 * 60 * 60 * 1000;

function makeId(prefix, seed) {
  return `${prefix}-${createHash('md5').update(seed).digest('hex').slice(0, 12)}`;
}

function decodeHtml(str) {
  return (str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, '');
}

function httpsGet(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': UA, ...headers }, timeout: 25000 }, (res) => {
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

function normalize(item) {
  return {
    id: item.id,
    text: item.text,
    textZh: item.textZh || null,
    translateFrom: item.translateFrom || null,
    translateFromLabel: item.translateFromLabel || null,
    author: {
      username: item.author.username,
      name: item.author.name,
      verified: false,
    },
    created_at: item.created_at,
    public_metrics: item.public_metrics || {},
    url: item.url,
    media: item.media || [],
    feedSource: item.feedSource,
  };
}

function isFreshForItem(item) {
  const age = Date.now() - new Date(item.created_at).getTime();
  if (item.feedSource === 'x') return age <= X_MAX_AGE_MS;
  return age <= MAX_AGE_MS;
}

function isFresh(iso) {
  return Date.now() - new Date(iso).getTime() <= MAX_AGE_MS;
}

async function fetchHackerNews(limit = 50) {
  const [topIds, newIds] = await Promise.all([
    httpsGet('https://hacker-news.firebaseio.com/v0/topstories.json').then(JSON.parse).catch(() => []),
    httpsGet('https://hacker-news.firebaseio.com/v0/newstories.json').then(JSON.parse).catch(() => []),
  ]);
  const ids = [...new Set([...newIds.slice(0, 25), ...topIds.slice(0, limit)])].slice(0, limit + 25);

  const items = await Promise.all(
    ids.map(async (id) => {
      try {
        const s = JSON.parse(await httpsGet(`https://hacker-news.firebaseio.com/v0/item/${id}.json`));
        if (!s || s.type !== 'story' || !s.title) return null;
        const created = new Date(s.time * 1000).toISOString();
        if (!isFresh(created)) return null;
        const text = s.title + (s.url ? `\n${s.url}` : '');
        return normalize({
          id: `hn-${s.id}`,
          text,
          author: { username: s.by || 'hn', name: `HN · ${s.by || 'user'}` },
          created_at: created,
          public_metrics: { like_count: s.score || 0, retweet_count: 0, reply_count: s.descendants || 0 },
          url: s.url || `https://news.ycombinator.com/item?id=${s.id}`,
          feedSource: 'hackernews',
        });
      } catch {
        return null;
      }
    })
  );
  return items.filter(Boolean);
}

function parseAtomEntries(xml, sub, limit) {
  const items = [];
  const parts = xml.split('<entry>').slice(1);
  for (const block of parts) {
    if (items.length >= limit) break;
    const title = decodeHtml(
      (block.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/) || [])[1] || ''
    ).trim();
    const updated = (block.match(/<updated>(.*?)<\/updated>/) || [])[1] || '';
    const link = (block.match(/<link[^>]+href="([^"]+)"/) || [])[1] || '';
    const author = (block.match(/<name>(?:\/u\/)?([^<]+)<\/name>/) || [])[1] || sub;
    if (!title) continue;
    const created = updated ? new Date(updated).toISOString() : new Date().toISOString();
    if (!isFresh(created)) continue;
    items.push(normalize({
      id: makeId('reddit', link || title),
      text: title,
      author: { username: author, name: `r/${sub}` },
      created_at: created,
      public_metrics: { like_count: 0, retweet_count: 0, reply_count: 0 },
      url: link,
      feedSource: 'reddit',
    }));
  }
  return items;
}

async function fetchRedditRss(sub, limit = 15) {
  const url = `https://www.reddit.com/r/${sub}/new.rss?limit=${limit}`;
  const xml = await httpsGet(url);
  return parseAtomEntries(xml, sub, limit);
}

async function fetchRedditPullpush(sub, limit = 10) {
  const after = Math.floor((Date.now() - MAX_AGE_MS) / 1000);
  const params = new URLSearchParams({
    subreddit: sub,
    size: String(limit),
    sort: 'desc',
    sort_type: 'created_utc',
    after: String(after),
  });
  const url = `https://api.pullpush.io/reddit/search/submission/?${params}`;
  const raw = JSON.parse(await httpsGet(url));
  return (raw.data || [])
    .filter((p) => p?.title && p.created_utc * 1000 >= Date.now() - MAX_AGE_MS)
    .filter((p) => !/daily\s+(general\s+)?discussion|weekly\s+thread|monthly\s+thread/i.test(p.title || ''))
    .map((p) => normalize({
      id: makeId('reddit', String(p.id)),
      text: decodeHtml(p.title),
      author: { username: p.author || sub, name: `r/${sub}` },
      created_at: new Date(p.created_utc * 1000).toISOString(),
      public_metrics: { like_count: p.score || 0, retweet_count: 0, reply_count: p.num_comments || 0 },
      url: p.url?.startsWith('http') ? p.url : `https://reddit.com${p.permalink || ''}`,
      feedSource: 'reddit',
    }));
}

async function fetchReddit(sub, limit = 20) {
  try {
    const rss = await fetchRedditRss(sub, limit);
    if (rss.length > 0) return rss;
  } catch {
    /* fallback */
  }
  return fetchRedditPullpush(sub, limit).catch(() => []);
}

async function fetchGoogleNews(query, limit = 18) {
  const params = new URLSearchParams({ q: query, hl: 'en-US', gl: 'US', ceid: 'US:en' });
  const xml = await httpsGet(`https://news.google.com/rss/search?${params}`);
  const items = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = re.exec(xml)) && items.length < limit) {
    const block = m[1];
    const title = (block.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/) || block.match(/<title>(.*?)<\/title>/))?.[1] || '';
    const link = (block.match(/<link>(.*?)<\/link>/) || [])[1] || '';
    const pub = (block.match(/<pubDate>(.*?)<\/pubDate>/) || [])[1] || '';
    const source = (block.match(/<source[^>]*>(.*?)<\/source>/) || [])[1] || 'Google News';
    if (!title) continue;
    if (/daily\s+(general\s+)?discussion|weekly\s+thread|monthly\s+thread|options\s+trading\s+thread/i.test(title)) continue;
    const cleanTitle = decodeHtml(title);
    const created = pub ? new Date(pub).toISOString() : new Date().toISOString();
    if (!isFresh(created)) continue;
    items.push(normalize({
      id: makeId('gn', link || cleanTitle),
      text: cleanTitle,
      author: { username: 'news', name: decodeHtml(source) },
      created_at: created,
      public_metrics: { like_count: 0, retweet_count: 0, reply_count: 0 },
      url: link,
      feedSource: 'news',
    }));
  }
  return items;
}

function matchQuery(text, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  return q.split(/\s+/).some((word) => word.length > 1 && t.includes(word));
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchXSource(query, contextTexts) {
  if (getXMode() === 'foryou' && isLoggedIn()) {
    return fetchForYouX(query || '');
  }
  return fetchAllX(query || '', contextTexts);
}

async function fetchAllReddit() {
  const batches = [];
  for (const sub of REDDIT_SUBS) {
    try {
      batches.push(await fetchReddit(sub, 18));
    } catch {
      batches.push([]);
    }
    await sleep(150);
  }
  return batches;
}

async function fetchAllSources(query) {
  const [hn, redditBatches, newsBatches] = await Promise.all([
    fetchHackerNews(50).catch(() => []),
    fetchAllReddit(),
    Promise.all(NEWS_QUERIES.map((q) => fetchGoogleNews(q, 18).catch(() => []))),
  ]);

  const contextTexts = [
    ...hn,
    ...redditBatches.flat(),
    ...newsBatches.flat(),
  ].map((item) => item.text);

  const xTweets = await fetchXSource(query || '', contextTexts).catch(() => []);

  const batches = [hn, ...redditBatches, ...newsBatches, xTweets];
  const seen = new Map();
  for (const batch of batches) {
    for (const item of batch) {
      if (!seen.has(item.id) && matchQuery(item.text, query) && isFreshForItem(item)) {
        seen.set(item.id, item);
      }
    }
  }

  return [...seen.values()].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

function scoreOneTweet(tweet) {
  const { score, reasons } = scoreTweet(tweet);
  let infoScore = score;
  const scoreReasons = [...reasons];
  if (tweet.feedSource === 'news') {
    infoScore = Math.min(100, Math.max(infoScore + 18, 40));
    scoreReasons.push('新闻源');
  }
  if (tweet.feedSource === 'hackernews') {
    infoScore = Math.min(100, Math.max(infoScore + 18, 42));
    scoreReasons.push('HN');
  }
  if (tweet.feedSource === 'reddit') {
    infoScore = Math.min(100, Math.max(infoScore + 22, 45));
    scoreReasons.push('Reddit');
  }
  if (tweet.feedSource === 'x') {
    infoScore = Math.min(100, Math.max(infoScore + 20, 50));
    scoreReasons.push('X');
    const likes = tweet.public_metrics?.like_count || 0;
    if (likes >= 1000) {
      infoScore = Math.min(100, infoScore + 8);
      scoreReasons.push('高互动');
    }
  }
  const ageH = (Date.now() - new Date(tweet.created_at)) / 3600000;
  if (ageH <= 6) {
    infoScore = Math.min(100, infoScore + 10);
    scoreReasons.push('6小时内');
  } else if (ageH <= 24) {
    infoScore = Math.min(100, infoScore + 6);
    scoreReasons.push('24小时内');
  }
  return { ...tweet, infoScore, scoreReasons, category: classify(tweet.text) };
}

function enrichTweets(tweets) {
  return tweets
    .map(scoreOneTweet)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

let rawCache = { ts: 0, query: '', data: [] };
let enrichedCache = { ts: 0, query: '', rawTotal: 0, items: [] };
const CACHE_MS = 90 * 1000;

async function fetchAllSourcesCached(query) {
  const q = query || '';
  if (rawCache.data.length > 0 && Date.now() - rawCache.ts < CACHE_MS && rawCache.query === q) {
    return rawCache.data;
  }
  const data = await fetchAllSources(q);
  rawCache = { ts: Date.now(), query: q, data };
  return data;
}

async function getEnrichedCached(query) {
  const q = query || '';
  if (
    enrichedCache.items.length > 0
    && enrichedCache.query === q
    && Date.now() - enrichedCache.ts < CACHE_MS
  ) {
    return enrichedCache;
  }

  const raw = await fetchAllSourcesCached(q);
  const items = enrichTweets(raw);
  enrichedCache = { ts: Date.now(), query: q, rawTotal: raw.length, items };
  return enrichedCache;
}

async function getFilteredTweets({ query, limit }) {
  const { rawTotal, items } = await getEnrichedCached(query || '');

  const llmScored = await scoreTweetsWithLlm(items);
  let tweets = llmScored.items;
  if (limit && tweets.length > limit) tweets = tweets.slice(0, limit);

  // 翻译改由前端按需请求，避免阻塞首屏
  tweets = await translateItems(tweets, 12);

  return {
    tweets,
    source: 'feeds',
    rawTotal,
    scoredTotal: items.length,
    llmScoring: llmScored.used,
    llmConfigured: isLlmConfigured(),
    llmError: llmScored.error,
    incremental: false,
    feeds: ['Hacker News', 'Reddit', 'Google News', 'X'],
    breakdown: countBySource(items),
    maxAgeHours: MAX_AGE_MS / 3600000,
  };
}

function countBySource(items) {
  const counts = { hackernews: 0, reddit: 0, news: 0, x: 0 };
  for (const item of items) {
    if (counts[item.feedSource] !== undefined) counts[item.feedSource]++;
  }
  return counts;
}

module.exports = { getFilteredTweets, fetchAllSources };
