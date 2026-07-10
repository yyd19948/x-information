function processTweetsLocally() {
  const { scoreTweet } = window.XFilter;
  const { classify } = window.XClassifier;
  const raw = window.XDemoData.tweets;

  return raw
    .map((tweet) => {
      const { score, reasons } = scoreTweet(tweet);
      return {
        ...tweet,
        feedSource: tweet.feedSource || 'x',
        infoScore: score,
        scoreReasons: reasons,
        category: classify(tweet.text),
      };
    })
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

function isStaticHost() {
  return location.hostname.includes('github.io');
}

async function fetchFromServer(params) {
  const qs = new URLSearchParams({ ...params, _: Date.now() }).toString();
  const res = await fetch(`api/tweets?${qs}`, { cache: 'no-store' });
  const ct = res.headers.get('content-type') || '';

  if (!ct.includes('json')) {
    throw new Error('API unavailable');
  }

  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data;
}

async function fetchTweets(params) {
  try {
    return await fetchFromServer({ ...params, category: 'all' });
  } catch (err) {
    // 仅 GitHub Pages 等纯静态环境降级到演示数据
    if (isStaticHost()) {
      const tweets = processTweetsLocally();
      return {
        tweets,
        meta: {
          source: 'demo',
          rawTotal: window.XDemoData.tweets.length,
          scoredTotal: tweets.length,
          breakdown: { hackernews: 2, reddit: 1, news: 2, x: 5 },
          updatedAt: new Date().toISOString(),
          hasApiKey: false,
          pollIntervalSec: 180,
          fallbackReason: err.message,
        },
      };
    }
    throw new Error('无法连接 API。请先运行 node server.js，然后访问 http://localhost:3000');
  }
}

async function fetchCategories() {
  try {
    const res = await fetch('api/categories', { cache: 'no-store' });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('json')) {
      const data = await res.json();
      if (data.categories) return data;
    }
  } catch {
    /* fall through */
  }
  return { categories: window.XClassifier.getCategories() };
}

async function fetchStatus() {
  try {
    const res = await fetch('api/status', { cache: 'no-store' });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('json')) return res.json();
  } catch {
    /* fall through */
  }
  return { hasApiKey: false, pollIntervalSec: 180, xMode: 'discover', xLoggedIn: false };
}

async function fetchReplies(id) {
  const res = await fetch(`api/replies?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || '评论加载失败');
  return data.replies || [];
}

window.XClientApi = { fetchTweets, fetchCategories, fetchStatus, fetchReplies, processTweetsLocally };
