const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const state = {
  category: 'all',
  minScore: 45,
  query: '',
  allTweets: [],
  meta: null,
  seenIds: new Set(),
  pollTimer: null,
  pollIntervalSec: 180,
  requestId: 0,
};

const CATEGORY_COLORS = {
  stocks: '#00ba7c',
  tech: '#1d9bf0',
  startup: '#ff7a00',
  finance: '#ffd400',
  ai: '#7856ff',
  product: '#f91880',
  other: '#8b98a5',
};

function getFilteredTweets() {
  if (state.category === 'all') return state.allTweets;
  return state.allTweets.filter((t) => t.category.id === state.category);
}

function linkify(text) {
  return text.replace(
    /(https?:\/\/[^\s]+)/g,
    '<a href="$1" target="_blank" rel="noopener">$1</a>'
  );
}

function formatTime(iso) {
  const d = new Date(iso);
  const now = new Date();
  const diff = (now - d) / 1000;
  if (diff < 60) return '刚刚';
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
  return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatUpdated(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function renderTweet(tweet, isNew) {
  const scoreClass = tweet.infoScore >= 70 ? 'high' : '';
  const catColor = CATEGORY_COLORS[tweet.category.id] || CATEGORY_COLORS.other;
  const initial = (tweet.author.name || tweet.author.username || '?')[0].toUpperCase();
  const newBadge = isNew ? '<span class="new-badge">新</span>' : '';

  const reasons = (tweet.scoreReasons || [])
    .map((r) => `<span class="reason-chip">${r}</span>`)
    .join('');

  const metrics = tweet.public_metrics || {};
  const url = tweet.url || '#';

  return `
    <article class="card${isNew ? ' card-new' : ''}" data-id="${tweet.id}">
      <div class="card-header">
        <div class="author">
          <div class="avatar">${initial}</div>
          <div class="author-info">
            <span class="author-name">
              ${tweet.author.name || tweet.author.username}
              ${tweet.author.verified ? '<span class="verified">✓</span>' : ''}
              ${newBadge}
            </span>
            <span class="author-handle">@${tweet.author.username}</span>
          </div>
        </div>
        <div class="card-meta">
          <span class="score-badge ${scoreClass}">信息分 ${tweet.infoScore}</span>
          <span class="category-tag" style="background:${catColor}22;color:${catColor}">${tweet.category.label}</span>
        </div>
      </div>
      <p class="card-text">${linkify(tweet.text)}</p>
      ${reasons ? `<div class="reasons">${reasons}</div>` : ''}
      <div class="card-footer">
        <div class="metrics">
          <span>♥ ${metrics.like_count || 0}</span>
          <span>↻ ${metrics.retweet_count || 0}</span>
          <span>💬 ${metrics.reply_count || 0}</span>
        </div>
        <div>
          <span>${formatTime(tweet.created_at)}</span>
          ${url !== '#' ? ` · <a class="external-link" href="${url}" target="_blank" rel="noopener">查看原文</a>` : ''}
        </div>
      </div>
    </article>
  `;
}

function updateSourceBadge(meta) {
  const badge = $('#sourceBadge');
  const banner = $('#demoBanner');
  if (!badge || !meta) return;

  if (meta.hasApiKey && meta.source === 'api') {
    const mins = Math.round((meta.pollIntervalSec || 180) / 60);
    badge.textContent = `实时 · 每${mins}分钟更新`;
    badge.className = 'source-badge api';
    if (banner) banner.classList.add('hidden');
  } else if (meta.source === 'demo') {
    badge.textContent = '演示模式';
    badge.className = 'source-badge warn';
    badge.title = meta.fallbackReason || '';
    if (banner) banner.classList.remove('hidden');
  } else {
    badge.textContent = '未连接 API';
    badge.className = 'source-badge warn';
    if (banner) banner.classList.add('hidden');
  }
}

function mergeTweets(existing, incoming) {
  const map = new Map();
  for (const t of incoming) map.set(t.id, t);
  for (const t of existing) {
    if (!map.has(t.id)) map.set(t.id, t);
  }
  return [...map.values()].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

function showToast(msg) {
  let toast = $('#toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 3000);
}

function updateLastRefreshed(iso, newCount) {
  const el = $('#lastUpdated');
  if (!el) return;
  let text = iso ? `更新于 ${formatUpdated(iso)}` : '';
  if (newCount > 0) text += ` · +${newCount} 条新内容`;
  el.textContent = text;
}

function setActiveTab(id) {
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.category === id));
}

function renderFeed(highlightNew = false) {
  const feed = $('#feed');
  const tweets = getFilteredTweets();

  if (tweets.length === 0) {
    feed.innerHTML = '<div class="empty">该分类下暂无内容，试试其他分类或降低信息分</div>';
    return;
  }

  const newIds = new Set();
  if (highlightNew) {
    for (const t of tweets) {
      if (!state.seenIds.has(t.id)) newIds.add(t.id);
    }
  }

  feed.innerHTML = tweets
    .map((t) => renderTweet(t, highlightNew && newIds.has(t.id)))
    .join('');
}

function schedulePoll() {
  if (state.pollTimer) clearInterval(state.pollTimer);
  const ms = (state.pollIntervalSec || 180) * 1000;
  state.pollTimer = setInterval(() => fetchTweets({ silent: true, incremental: true }), ms);
}

async function fetchTweets({ silent = false, resetSeen = false, incremental = false } = {}) {
  const reqId = ++state.requestId;
  const feed = $('#feed');
  const btn = $('#searchBtn');
  const refreshBtn = $('#refreshBtn');

  if (!silent) {
    btn.disabled = true;
    refreshBtn.disabled = true;
    feed.innerHTML = '<div class="loading">正在获取最新信息…</div>';
  }

  if (resetSeen) state.seenIds.clear();

  const sinceId = incremental && state.allTweets.length > 0 ? state.allTweets[0].id : null;

  try {
    const data = await window.XClientApi.fetchTweets({
      q: state.query,
      minScore: state.minScore,
      since_id: sinceId || '',
    });

    if (reqId !== state.requestId) return;

    if (data.meta?.pollIntervalSec) {
      state.pollIntervalSec = data.meta.pollIntervalSec;
    }

    const incoming = data.tweets || [];
    const prevIds = new Set(state.allTweets.map((t) => t.id));
    let newCount = 0;

    if (incremental && sinceId && incoming.length > 0) {
      state.allTweets = mergeTweets(state.allTweets, incoming);
      newCount = incoming.filter((t) => !prevIds.has(t.id)).length;
    } else {
      state.allTweets = incoming;
      if (!resetSeen && prevIds.size > 0) {
        newCount = incoming.filter((t) => !prevIds.has(t.id)).length;
      }
    }

    state.meta = data.meta;

    updateSourceBadge(state.meta);
    updateLastRefreshed(state.meta.updatedAt, newCount);

    if (newCount > 0) {
      showToast(`发现 ${newCount} 条新内容`);
    } else if (!silent) {
      showToast('已刷新，暂无新内容');
    }

    const hadSeen = state.seenIds.size > 0;
    renderFeed(hadSeen && !resetSeen);

    for (const t of state.allTweets) state.seenIds.add(t.id);

    schedulePoll();
  } catch (err) {
    if (reqId !== state.requestId) return;
    if (!silent) {
      feed.innerHTML = `<div class="error">${err.message}</div>`;
    }
  } finally {
    if (reqId === state.requestId) {
      btn.disabled = false;
      refreshBtn.disabled = false;
    }
  }
}

function selectCategory(id) {
  state.category = id;
  setActiveTab(id);
  renderFeed(false);
}

async function loadCategories() {
  const { categories } = await window.XClientApi.fetchCategories();
  const container = $('#categoryTabs');

  for (const cat of categories) {
    const btn = document.createElement('button');
    btn.className = 'tab';
    btn.type = 'button';
    btn.dataset.category = cat.id;
    btn.textContent = cat.label;
    container.appendChild(btn);
  }
}

function init() {
  const slider = $('#scoreSlider');
  const scoreValue = $('#scoreValue');
  const queryInput = $('#queryInput');

  $('#categoryTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    selectCategory(btn.dataset.category);
  });

  slider.addEventListener('input', () => {
    state.minScore = parseInt(slider.value, 10);
    scoreValue.textContent = slider.value;
  });

  slider.addEventListener('change', () => {
    state.seenIds.clear();
    fetchTweets({ resetSeen: true });
  });

  $('#searchBtn').addEventListener('click', () => {
    state.query = queryInput.value.trim();
    state.seenIds.clear();
    fetchTweets({ resetSeen: true });
  });

  $('#refreshBtn').addEventListener('click', () => {
    fetchTweets({ silent: false, incremental: true });
  });

  queryInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      state.query = queryInput.value.trim();
      state.seenIds.clear();
      fetchTweets({ resetSeen: true });
    }
  });

  window.XClientApi.fetchStatus().then((status) => {
    if (status.pollIntervalSec) state.pollIntervalSec = status.pollIntervalSec;
  });

  loadCategories().then(() => fetchTweets());
}

init();
