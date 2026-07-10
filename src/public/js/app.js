const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const state = {
  category: 'all',
  feedSource: 'all',
  minScore: 28,
  fetchLimit: 100,
  query: '',
  allTweets: [],
  meta: null,
  xMode: 'discover',
  xLoggedIn: false,
  seenIds: new Set(),
  pollTimer: null,
  pollIntervalSec: 180,
  requestId: 0,
};

const FEED_LABELS = { hackernews: 'HN', reddit: 'Reddit', news: '新闻', x: 'X' };

const CATEGORY_COLORS = {
  stocks: '#00ba7c',
  tech: '#1d9bf0',
  startup: '#ff7a00',
  finance: '#ffd400',
  ai: '#7856ff',
  product: '#f91880',
  other: '#71767b',
};

const AVATAR_COLORS = ['#1d9bf0', '#7856ff', '#f91880', '#ff7a00', '#00ba7c', '#794bc4', '#e0245e', '#17bf63'];

const ICONS = {
  reply: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.183-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.3l5.087-2.81c1.951-1.08 3.163-3.13 3.163-5.36 0-3.39-2.744-6.13-6.129-6.13H9.756z"/></svg>',
  retweet: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z"/></svg>',
  like: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 21.638h-.014C9.403 21.59 1.95 14.856 1.95 8.478c0-3.064 2.525-5.754 5.403-5.754 2.29 0 3.83 1.58 4.646 2.73.814-1.148 2.354-2.73 4.645-2.73 2.88 0 5.404 2.69 5.404 5.755 0 6.376-7.454 13.11-10.037 13.157H12z"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2.59l5.7 5.7-1.41 1.42L13 6.41V16h-2V6.41l-3.29 3.3-1.42-1.42L12 2.59zM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5C4.11 21 3 19.88 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2z"/></svg>',
  verified: '<svg viewBox="0 0 22 22" width="18" height="18"><path fill="currentColor" d="M20.396 11c-.018-.646-.215-1.279-.57-1.836-.354-.557-.852-1.017-1.438-1.328-.586-.312-1.247-.471-1.916-.462-.669.009-1.326.185-1.902.512-.576.327-1.047.794-1.366 1.348-.319.554-.478 1.186-.461 1.826.017.64.215 1.272.57 1.829.354.556.852 1.016 1.438 1.327.586.312 1.247.471 1.916.462.669-.009 1.326-.185 1.902-.512.576-.327 1.047-.794 1.366-1.348.319-.554.478-1.186.461-1.826zM9.001 14.001l-3.5-3.5 1.41-1.41 2.09 2.09 4.59-4.59 1.41 1.41-6 6z"/></svg>',
};

function getFilteredTweets() {
  let list = state.allTweets.filter((t) => (t.infoScore ?? 0) >= state.minScore);
  if (state.feedSource !== 'all') {
    list = list.filter((t) => t.feedSource === state.feedSource);
  }
  if (state.category !== 'all') {
    list = list.filter((t) => t.category.id === state.category);
  }
  return list;
}

function avatarColor(username) {
  let hash = 0;
  const s = username || 'user';
  for (let i = 0; i < s.length; i++) hash = s.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function normalizeAuthor(tweet) {
  const src = tweet.feedSource;
  const a = tweet.author || {};
  if (src === 'hackernews') {
    return {
      name: a.name || `HN · ${a.username}`,
      handle: a.username || 'hn',
      verified: false,
    };
  }
  if (src === 'reddit') {
    return {
      name: a.name || `r/${a.username}`,
      handle: a.username || 'reddit',
      verified: false,
    };
  }
  if (src === 'news') {
    return {
      name: a.name || '新闻',
      handle: 'news',
      verified: false,
    };
  }
  return {
    name: a.name || a.username || '用户',
    handle: a.username || 'user',
    verified: Boolean(a.verified),
  };
}

function formatCount(n) {
  const num = Number(n) || 0;
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return String(num);
}

function linkify(text) {
  return (text || '')
    .replace(/@([A-Za-z0-9_]{1,15})/g, '<a href="https://x.com/$1" target="_blank" rel="noopener">@$1</a>')
    .replace(/#([\w\u4e00-\u9fff]+)/g, '<a href="https://x.com/hashtag/$1" target="_blank" rel="noopener">#$1</a>')
    .replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
}

function formatTime(iso) {
  const d = new Date(iso);
  const now = new Date();
  const diff = (now - d) / 1000;
  if (diff < 60) return '刚刚';
  if (diff < 3600) return `${Math.floor(diff / 60)}分钟`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}小时`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}天`;
  return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
}

function formatUpdated(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(str) {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function needsTranslationClient(text) {
  const sample = (text || '').slice(0, 400);
  const cjk = (sample.match(/[\u4e00-\u9fff]/g) || []).length;
  const len = sample.replace(/\s+/g, '').length;
  return len > 8 && cjk / len < 0.2;
}

function renderTranslationBlock(tweet) {
  if (tweet.textZh) {
    const fromLabel = tweet.translateFromLabel || tweet.translateFrom || '外语';
    return `
      <div class="post-translate" data-translate-id="${tweet.id}">
        <div class="post-translate-body">${linkify(escapeHtml(tweet.textZh))}</div>
        <div class="post-translate-meta">
          <span class="translate-from">翻译自 ${escapeHtml(fromLabel)}</span>
          <button type="button" class="btn-toggle-original" data-id="${tweet.id}">隐藏原文</button>
        </div>
      </div>`;
  }
  if (needsTranslationClient(tweet.text)) {
    return `
      <div class="post-translate post-translate-pending" data-translate-id="${tweet.id}">
        <span class="translate-status">正在翻译…</span>
      </div>`;
  }
  return '';
}

function renderMedia(tweet) {
  const media = Array.isArray(tweet.media)
    ? tweet.media.filter((item) => item?.url?.startsWith('https://')).slice(0, 4)
    : [];
  if (media.length === 0) return '';

  const cells = media.map((item) => `
    <a class="post-media-item" href="${escapeHtml(tweet.url || item.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">
      <img src="${escapeHtml(item.url)}" alt="${escapeHtml(item.altText || (item.type === 'video' ? '视频预览图' : '推文图片'))}" loading="lazy" />
      ${item.type === 'video' ? '<span class="post-media-video">视频</span>' : ''}
    </a>
  `).join('');
  return `<div class="post-media post-media-${media.length}">${cells}</div>`;
}

function renderReplies(replies) {
  if (replies.length === 0) {
    return '<section class="post-replies"><div class="post-replies-empty">暂无可显示的评论</div></section>';
  }
  const items = replies.map((reply) => {
    const author = normalizeAuthor(reply);
    const avatar = avatarColor(author.handle);
    return `
      <article class="reply-item">
        <div class="reply-avatar" style="background:${avatar}">${escapeHtml((author.name || '?')[0].toUpperCase())}</div>
        <div class="reply-body">
          <div class="reply-header">
            <span class="reply-name">${escapeHtml(author.name)}</span>
            <span class="reply-handle">@${escapeHtml(author.handle)}</span>
            <span class="post-dot">·</span>
            <span class="post-time">${formatTime(reply.created_at)}</span>
          </div>
          <div class="reply-text">${linkify(escapeHtml(reply.text))}</div>
        </div>
      </article>`;
  }).join('');
  return `<section class="post-replies"><div class="post-replies-title">评论 · ${replies.length}</div>${items}</section>`;
}

function renderTweet(tweet, isNew) {
  const author = normalizeAuthor(tweet);
  const initial = (author.name || '?')[0].toUpperCase();
  const color = avatarColor(author.handle);
  const metrics = tweet.public_metrics || {};
  const url = tweet.url || '#';
  const catColor = CATEGORY_COLORS[tweet.category?.id] || CATEGORY_COLORS.other;
  const scoreClass = tweet.infoScore >= 70 ? 'high' : '';
  const src = tweet.feedSource || 'x';
  const srcLabel = FEED_LABELS[src] || src;
  const verified = author.verified ? `<span class="post-verified">${ICONS.verified}</span>` : '';
  const newDot = isNew ? '<span class="post-new-dot" title="新"></span>' : '';

  const reasons = (tweet.scoreReasons || [])
    .slice(0, 3)
    .map((r) => `<span class="meta-chip">${escapeHtml(r)}</span>`)
    .join('');

  const textHtml = linkify(escapeHtml(tweet.text));
  const transHtml = renderTranslationBlock(tweet);
  const mediaHtml = renderMedia(tweet);
  const originalClass = tweet.textZh ? 'post-text post-text-original' : 'post-text';

  return `
    <article class="post${isNew ? ' post-new' : ''}" data-id="${tweet.id}" data-url="${escapeHtml(url)}">
      <div class="post-avatar" style="background:${color}">${initial}</div>
      <div class="post-body">
        <div class="post-header">
          <span class="post-name">${escapeHtml(author.name)}</span>
          ${verified}
          <span class="post-handle">@${escapeHtml(author.handle)}</span>
          <span class="post-dot">·</span>
          <span class="post-time">${formatTime(tweet.created_at)}</span>
          <span class="post-source post-source-${src === 'hackernews' ? 'hn' : src}">${srcLabel}</span>
          ${newDot}
        </div>
        <div class="${originalClass}">${textHtml}</div>
        ${mediaHtml}
        ${transHtml}
        <div class="post-actions">
          ${src === 'x'
            ? `<button type="button" class="action-btn action-reply action-load-replies" data-id="${tweet.id}">${ICONS.reply}<span>${formatCount(metrics.reply_count)}</span></button>`
            : `<span class="action-btn action-reply">${ICONS.reply}<span>${formatCount(metrics.reply_count)}</span></span>`}
          <span class="action-btn action-retweet">${ICONS.retweet}<span>${formatCount(metrics.retweet_count)}</span></span>
          <span class="action-btn action-like">${ICONS.like}<span>${formatCount(metrics.like_count)}</span></span>
          ${url !== '#' ? `<a class="action-btn action-share" href="${escapeHtml(url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${ICONS.share}</a>` : ''}
        </div>
        <div class="post-meta">
          <span class="meta-chip meta-score ${scoreClass}">${tweet.infoScore} 分</span>
          ${tweet.scoreSource === 'llm' ? '<span class="meta-chip">AI 评分</span>' : ''}
          <span class="meta-chip meta-category" style="color:${catColor}">${escapeHtml(tweet.category?.label || '')}</span>
          ${reasons}
        </div>
      </div>
    </article>
  `;
}

function updateSourceBadge(meta) {
  const badge = $('#sourceBadge');
  const stats = $('#filterStats');
  const banner = $('#demoBanner');
  if (!badge || !meta) return;

  if (meta.source === 'feeds') {
    const bd = meta.breakdown;
    const parts = bd ? `HN ${bd.hackernews || 0} · Reddit ${bd.reddit || 0} · 新闻 ${bd.news || 0} · X ${bd.x || 0}` : '';
    const xMode = meta.xMode || state.xMode;
    const xLabel = xMode === 'foryou'
      ? (meta.xLoggedIn ? ' · X 为你推荐' : ' · X 为你推荐(未登录)')
      : '';
    const scoringLabel = meta.llmScoring
      ? ' · 大模型评分'
      : (meta.llmConfigured ? ' · 大模型评分待重试' : ' · 规则评分');
    badge.textContent = (parts || '多源实时') + xLabel + scoringLabel;
    badge.className = 'source-badge api';
    if (banner) banner.classList.add('hidden');
  } else if (meta.source === 'demo') {
    badge.textContent = '离线演示';
    badge.className = 'source-badge warn';
    if (banner) banner.classList.remove('hidden');
  } else {
    badge.textContent = '加载中';
    badge.className = 'source-badge';
  }

  if (stats) {
    const shown = getFilteredTweets().length;
    const scored = meta.scoredTotal ?? state.allTweets.length;
    const raw = meta.rawTotal;
    const parts = [];
    if (raw != null) parts.push(`采集 ${raw} 条`);
    if (scored != null) parts.push(`评分 ${scored} 条`);
    parts.push(`显示 ${shown} 条`);
    stats.textContent = parts.join(' · ');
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
  let text = iso ? formatUpdated(iso) : '';
  if (newCount > 0) text += ` +${newCount}`;
  el.textContent = text;
}

function setActiveTab(selector, attr, id) {
  $$(selector).forEach((t) => t.classList.toggle('active', t.dataset[attr] === id));
}

function selectFeedSource(id) {
  state.feedSource = id;
  setActiveTab('.tab-source', 'feed', id);
  renderFeed(false);
  updateSourceBadge(state.meta);
}

function selectCategory(id) {
  state.category = id;
  setActiveTab('#categoryTabs .tab', 'category', id);
  renderFeed(false);
  updateSourceBadge(state.meta);
}

function renderFeed(highlightNew = false) {
  const feed = $('#feed');
  const tweets = getFilteredTweets();

  if (tweets.length === 0) {
    const hints = [];
    if (state.minScore > 15) hints.push('降低信息分');
    if (state.feedSource !== 'all') hints.push('切换「全部」来源');
    if (state.category !== 'all') hints.push('切换「全部」分类');
    const hint = hints.length ? `，试试${hints.join('或')}` : '';
    feed.innerHTML = `<div class="empty">暂无符合筛选条件的内容${hint}</div>`;
    updateSourceBadge(state.meta);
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

  autoTranslateMissing();
}

function bindPostClicks() {
  $('#feed').addEventListener('click', (e) => {
    const repliesButton = e.target.closest('.action-load-replies');
    if (repliesButton) {
      e.stopPropagation();
      loadReplies(repliesButton);
      return;
    }

    const toggle = e.target.closest('.btn-toggle-original');
    if (toggle) {
      e.stopPropagation();
      const post = toggle.closest('.post');
      const original = post?.querySelector('.post-text-original');
      if (!original) return;
      const hidden = original.classList.toggle('is-hidden');
      toggle.textContent = hidden ? '显示原文' : '隐藏原文';
      return;
    }

    const post = e.target.closest('.post');
    if (!post || e.target.closest('a') || e.target.closest('button')) return;
    const url = post.dataset.url;
    if (url && url !== '#') window.open(url, '_blank', 'noopener');
  });
}

async function loadReplies(button) {
  const post = button.closest('.post');
  if (!post || button.disabled) return;
  const existing = post.querySelector('.post-replies');
  if (existing) {
    existing.remove();
    button.classList.remove('is-active');
    return;
  }

  button.disabled = true;
  button.classList.add('is-loading');
  try {
    const replies = await window.XClientApi.fetchReplies(button.dataset.id);
    const container = document.createElement('div');
    container.innerHTML = renderReplies(replies);
    const section = container.firstElementChild;
    post.querySelector('.post-actions')?.insertAdjacentElement('afterend', section);
    button.classList.add('is-active');
  } catch (err) {
    showToast(`评论加载失败：${err.message}`);
  } finally {
    button.disabled = false;
    button.classList.remove('is-loading');
  }
}

const translateQueue = new Set();

async function fetchTranslation(text) {
  const res = await fetch(`api/translate?text=${encodeURIComponent(text.slice(0, 480))}`, { cache: 'no-store' });
  if (!res.ok) return null;
  return res.json();
}

function patchPostTranslation(tweet) {
  const post = document.querySelector(`.post[data-id="${tweet.id}"]`);
  if (!post) return;

  const pending = post.querySelector('.post-translate-pending');
  if (pending) pending.remove();

  if (!tweet.textZh) return;

  const textEl = post.querySelector('.post-text');
  if (textEl) textEl.classList.add('post-text-original');

  const block = document.createElement('div');
  block.className = 'post-translate';
  block.dataset.translateId = tweet.id;
  const fromLabel = tweet.translateFromLabel || tweet.translateFrom || '外语';
  block.innerHTML = `
    <div class="post-translate-body">${linkify(escapeHtml(tweet.textZh))}</div>
    <div class="post-translate-meta">
      <span class="translate-from">翻译自 ${escapeHtml(fromLabel)}</span>
      <button type="button" class="btn-toggle-original" data-id="${tweet.id}">隐藏原文</button>
    </div>`;
  const anchor = post.querySelector('.post-actions');
  if (anchor) post.querySelector('.post-body').insertBefore(block, anchor);
}

async function autoTranslateMissing() {
  const tweets = getFilteredTweets().filter(
    (t) => !t.textZh && needsTranslationClient(t.text) && !translateQueue.has(t.id)
  );

  for (const t of tweets.slice(0, 40)) {
    translateQueue.add(t.id);
    try {
      const data = await fetchTranslation(t.text);
      if (data?.textZh) {
        const item = state.allTweets.find((x) => x.id === t.id);
        if (item) {
          item.textZh = data.textZh;
          item.translateFrom = data.translateFrom;
          item.translateFromLabel = data.translateFromLabel;
          patchPostTranslation(item);
        }
      } else {
        const pending = document.querySelector(`.post-translate-pending[data-translate-id="${t.id}"]`);
        if (pending) pending.remove();
      }
    } catch {
      const pending = document.querySelector(`.post-translate-pending[data-translate-id="${t.id}"]`);
      if (pending) pending.remove();
    }
    await new Promise((r) => setTimeout(r, 100));
  }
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
    feed.innerHTML = '<div class="loading">正在拉取多源内容并评分，约需 20–40 秒…</div>';
  }

  if (resetSeen) state.seenIds.clear();

  const sinceId = incremental && state.allTweets.length > 0 ? state.allTweets[0].id : null;

  try {
    const data = await window.XClientApi.fetchTweets({
      q: state.query,
      limit: state.fetchLimit,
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
    if (data.meta?.xMode) state.xMode = data.meta.xMode;
    if (data.meta?.xLoggedIn != null) state.xLoggedIn = data.meta.xLoggedIn;

    updateSourceBadge(state.meta);
    updateLastRefreshed(state.meta.updatedAt, newCount);

    if (newCount > 0) {
      showToast(`${newCount} 条新内容`);
    } else if (!silent) {
      showToast('已刷新');
    }

    const hadSeen = state.seenIds.size > 0;
    renderFeed(hadSeen && !resetSeen);

    for (const t of state.allTweets) state.seenIds.add(t.id);

    schedulePoll();
  } catch (err) {
    if (reqId !== state.requestId) return;
    updateSourceBadge({ source: 'error', hasApiKey: false });
    if (!silent) {
      feed.innerHTML = `<div class="error">
        <strong>无法获取数据</strong>
        ${escapeHtml(err.message)}
      </div>`;
    }
  } finally {
    if (reqId === state.requestId) {
      btn.disabled = false;
      refreshBtn.disabled = false;
    }
  }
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

function applyXStatus(status) {
  if (!status) return;
  if (status.pollIntervalSec) state.pollIntervalSec = status.pollIntervalSec;
  if (status.xMode) state.xMode = status.xMode;
  if (status.xLoggedIn != null) state.xLoggedIn = status.xLoggedIn;

  const note = $('#xSessionNote');
  if (note) {
    if (state.xMode === 'foryou' && state.xLoggedIn) {
      note.textContent = 'X 已登录：正在读取本地 x-session.local.json 中的「为你推荐」凭证';
      note.className = 'x-session-note ok';
    } else if (state.xMode === 'foryou') {
      note.textContent = '未找到本地 X 凭证：请在 x-session.local.json 配置 authToken 和 ct0';
      note.className = 'x-session-note';
    } else {
      note.textContent = '当前为关键词发现模式';
      note.className = 'x-session-note';
    }
  }
}

function init() {
  const slider = $('#scoreSlider');
  const scoreValue = $('#scoreValue');
  const limitSlider = $('#limitSlider');
  const limitValue = $('#limitValue');
  const queryInput = $('#queryInput');

  bindPostClicks();

  $('#categoryTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-category]');
    if (!btn) return;
    selectCategory(btn.dataset.category);
  });

  $('#sourceTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-feed]');
    if (!btn) return;
    selectFeedSource(btn.dataset.feed);
  });

  slider.addEventListener('input', () => {
    state.minScore = parseInt(slider.value, 10);
    scoreValue.textContent = slider.value;
    renderFeed(false);
    updateSourceBadge(state.meta);
  });

  slider.addEventListener('change', () => {
    showToast(`信息分 ≥ ${state.minScore}`);
  });

  limitSlider.addEventListener('input', () => {
    state.fetchLimit = parseInt(limitSlider.value, 10);
    limitValue.textContent = limitSlider.value;
  });

  limitSlider.addEventListener('change', () => {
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
    if (status.fetchLimit) {
      state.fetchLimit = status.fetchLimit;
      limitSlider.value = state.fetchLimit;
      limitValue.textContent = state.fetchLimit;
    }
    applyXStatus(status);
  });

  loadCategories().then(() => fetchTweets());
}

init();
