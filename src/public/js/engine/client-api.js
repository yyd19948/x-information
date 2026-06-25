function processTweetsLocally({ minScore }) {
  const { filterTweets } = window.XFilter;
  const { classify } = window.XClassifier;
  const raw = window.XDemoData.tweets;

  return filterTweets(raw, minScore)
    .map((tweet) => ({ ...tweet, category: classify(tweet.text) }))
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
      const tweets = processTweetsLocally(params);
      return {
        tweets,
        meta: {
          source: 'demo',
          updatedAt: new Date().toISOString(),
          hasApiKey: false,
          pollIntervalSec: 180,
          fallbackReason: err.message,
        },
      };
    }
    throw err;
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
  return { hasApiKey: false, pollIntervalSec: 180 };
}

window.XClientApi = { fetchTweets, fetchCategories, fetchStatus, processTweetsLocally };
