const https = require('https');
const { filterTweets } = require('./filter');
const { classify } = require('./classifier');

const DEFAULT_QUERIES = [
  '(AI OR LLM OR GPT OR 大模型 OR machine learning) -is:retweet -is:reply',
  '(startup OR founder OR 创业 OR 融资 OR SaaS) -is:retweet -is:reply',
  '(stock OR stocks OR earnings OR 股票 OR A股 OR investing) -is:retweet -is:reply',
  '(programming OR developer OR 编程 OR 技术 OR open source) -is:retweet -is:reply',
];

function normalizeTweet(raw) {
  const author = raw.author || {};
  return {
    id: raw.id,
    text: raw.text,
    author: {
      username: author.username,
      name: author.name,
      verified: author.verified || false,
      profile_image_url: author.profile_image_url,
    },
    created_at: raw.created_at,
    public_metrics: raw.public_metrics || {},
    url: author.username ? `https://x.com/${author.username}/status/${raw.id}` : null,
  };
}

function httpsGet(url, headers) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers, timeout: 20000 }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode >= 400) {
            const detail = parsed.detail || parsed.title || data;
            reject(Object.assign(new Error(detail), { status: res.statusCode, body: parsed }));
          } else {
            resolve(parsed);
          }
        } catch {
          reject(new Error(`Invalid JSON response: ${data.slice(0, 200)}`));
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Request timeout')));
  });
}

async function fetchQuery(query, limit, bearerToken, sinceId) {
  const params = new URLSearchParams({
    query,
    max_results: String(Math.min(Math.max(limit, 10), 100)),
    'tweet.fields': 'created_at,public_metrics,author_id',
    'user.fields': 'name,username,verified,profile_image_url',
    expansions: 'author_id',
  });
  if (sinceId) params.set('since_id', sinceId);

  const url = `https://api.twitter.com/2/tweets/search/recent?${params}`;
  const data = await httpsGet(url, { Authorization: `Bearer ${bearerToken}` });

  const users = new Map((data.includes?.users || []).map((u) => [u.id, u]));
  return (data.data || []).map((tweet) => {
    const author = users.get(tweet.author_id) || {};
    return normalizeTweet({ ...tweet, author });
  });
}

function parseQueries(queryEnv) {
  if (!queryEnv) return DEFAULT_QUERIES;
  const parts = queryEnv.split('|').map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 ? parts : DEFAULT_QUERIES;
}

async function fetchFromApi(queryEnv, limitPerQuery, bearerToken, sinceId) {
  const queries = parseQueries(queryEnv);
  const perQuery = Math.max(10, Math.ceil(limitPerQuery / queries.length));

  const batches = await Promise.all(
    queries.map((q) => fetchQuery(q, perQuery, bearerToken, sinceId).catch(() => []))
  );

  const seen = new Map();
  for (const batch of batches) {
    for (const tweet of batch) {
      if (!seen.has(tweet.id)) seen.set(tweet.id, tweet);
    }
  }

  return [...seen.values()].sort(
    (a, b) => new Date(b.created_at) - new Date(a.created_at)
  );
}

function enrichTweets(tweets, minScore) {
  const filtered = filterTweets(tweets, minScore);
  return filtered
    .map((tweet) => ({ ...tweet, category: classify(tweet.text) }))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

async function getFilteredTweets({ query, limit, minScore, bearerToken, sinceId }) {
  if (!bearerToken) {
    throw new Error('未配置 X_BEARER_TOKEN，无法获取实时数据。请在 Render 环境变量中添加 API Token。');
  }

  const tweets = await fetchFromApi(query, limit, bearerToken, sinceId || null);
  const enriched = enrichTweets(tweets, minScore);

  return {
    tweets: enriched,
    source: 'api',
    total: tweets.length,
    filtered: enriched.length,
    incremental: Boolean(sinceId),
  };
}

module.exports = { getFilteredTweets, parseQueries, DEFAULT_QUERIES };
