const https = require('https');
const { createHash } = require('crypto');

const X_SEARCH_QUERIES = [
  'AI artificial intelligence',
  'startup funding venture',
  'stock market investing',
  '科技 创业 人工智能',
  '股票 A股 财经',
];

const PUBLIC_BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
const X_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const PER_PROFILE_LIMIT = 15;
const MAX_PROFILES = 28;
const FETCH_DELAY_MS = 250;
const X_CACHE_MS = 5 * 60 * 1000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';

const GQL_USER = '-oaLodhGbbnzJBACb1kk2Q';
const GQL_TWEETS = 'E3opETHurmVJflFsUBVuUQ';

const FEATURES_USER = {
  hidden_profile_subscriptions_enabled: true,
  rweb_tipjar_consumption_enabled: true,
  responsive_web_graphql_exclude_directive_enabled: true,
  verified_phone_label_enabled: false,
  subscriptions_verification_info_is_identity_verified_enabled: true,
  highlights_tweets_tab_ui_enabled: true,
  responsive_web_twitter_article_notes_tab_enabled: true,
  subscriptions_feature_can_gift_premium: true,
  creator_subscriptions_tweet_preview_api_enabled: true,
  responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
  responsive_web_graphql_timeline_navigation_enabled: true,
};

const FEATURES_TWEETS = {
  rweb_tipjar_consumption_enabled: true,
  responsive_web_graphql_exclude_directive_enabled: true,
  verified_phone_label_enabled: false,
  creator_subscriptions_tweet_preview_api_enabled: true,
  responsive_web_graphql_timeline_navigation_enabled: true,
  responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
  communities_web_enable_tweet_community_results_fetch: true,
  c9s_tweet_anatomy_moderator_badge_enabled: true,
  articles_preview_enabled: true,
  responsive_web_edit_tweet_api_enabled: true,
  graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
  view_counts_everywhere_api_enabled: true,
  longform_notetweets_consumption_enabled: true,
  responsive_web_twitter_article_tweet_consumption_enabled: true,
  tweet_awards_web_tipping_enabled: false,
  creator_subscriptions_quote_tweet_preview_enabled: false,
  freedom_of_speech_not_reach_fetch_enabled: true,
  standardized_nudges_misinfo: true,
  tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
  rweb_video_timestamps_enabled: true,
  longform_notetweets_rich_text_read_enabled: true,
  longform_notetweets_inline_media_enabled: true,
  responsive_web_enhance_cards_enabled: false,
};

let xCache = { ts: 0, query: '', data: [] };
let guestToken = null;
const userIdCache = new Map();

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function isFresh(iso) {
  return Date.now() - new Date(iso).getTime() <= X_MAX_AGE_MS;
}

function decodeHtml(str) {
  return (str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function buildQueries(userQuery) {
  const q = (userQuery || '').trim();
  if (q) return [q, ...X_SEARCH_QUERIES];
  return X_SEARCH_QUERIES;
}

function keywordTokens(queries) {
  const tokens = new Set();
  for (const q of queries) {
    for (const word of q.toLowerCase().split(/[\s,，、]+/)) {
      if (word.length > 2) tokens.add(word);
    }
  }
  return tokens;
}

function extractMentions(...texts) {
  const mentions = new Set();
  for (const text of texts) {
    if (!text) continue;
    for (const m of text.matchAll(/@([A-Za-z0-9_]{1,15})/g)) {
      const handle = m[1];
      if (handle.length > 1) mentions.add(handle);
    }
  }
  return [...mentions];
}

function matchesKeywords(text, tokens) {
  if (tokens.size === 0) return true;
  const lower = text.toLowerCase();
  for (const t of tokens) {
    if (lower.includes(t)) return true;
  }
  return false;
}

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

async function discoverMentionsFromGoogleNews(keyword) {
  const params = new URLSearchParams({
    q: `site:x.com ${keyword}`,
    hl: 'en-US',
    gl: 'US',
    ceid: 'US:en',
  });
  const xml = await httpsGet(`https://news.google.com/rss/search?${params}`);
  const texts = [];
  const re = /<title>(.*?)<\/title>/g;
  let m;
  while ((m = re.exec(xml))) {
    const title = decodeHtml(m[1]).replace(/\s*[-–—]\s*x\.com\s*$/i, '').trim();
    if (title && title !== 'Google News') texts.push(title);
  }
  return extractMentions(...texts);
}

function gqlUrl(op, hash, variables, features) {
  const params = new URLSearchParams({
    variables: JSON.stringify(variables),
    features: JSON.stringify(features),
  });
  return `https://api.x.com/graphql/${hash}/${op}?${params}`;
}

function apiRequest(method, url, extraHeaders = {}, body = null) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const opts = {
      hostname: u.hostname,
      path: u.pathname + u.search,
      method,
      headers: {
        'User-Agent': UA,
        Authorization: PUBLIC_BEARER,
        'x-twitter-active-user': 'yes',
        'x-twitter-client-language': 'en',
        ...extraHeaders,
      },
      timeout: 25000,
    };
    if (guestToken) opts.headers['x-guest-token'] = guestToken;

    const req = https.request(opts, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
    if (body) req.write(body);
    req.end();
  });
}

async function ensureGuestToken() {
  if (guestToken) return guestToken;
  const { status, body } = await apiRequest('POST', 'https://api.x.com/1.1/guest/activate.json');
  if (status !== 200) throw new Error(`guest token ${status}`);
  guestToken = JSON.parse(body).guest_token;
  return guestToken;
}

async function resolveUserId(username) {
  if (userIdCache.has(username)) return userIdCache.get(username);
  await ensureGuestToken();
  const url = gqlUrl('UserByScreenName', GQL_USER, { screen_name: username, withSafetyModeUserFields: true }, FEATURES_USER);
  const { status, body } = await apiRequest('GET', url);
  if (status === 401) {
    guestToken = null;
    await ensureGuestToken();
    return resolveUserId(username);
  }
  if (status !== 200) return null;
  const result = JSON.parse(body)?.data?.user?.result;
  const userId = result?.rest_id;
  const user = result?.legacy;
  if (userId) {
    userIdCache.set(username, { id: userId, name: user?.name || username, username });
  }
  return userId ? userIdCache.get(username) : null;
}

function extractMedia(legacy) {
  const media = legacy?.extended_entities?.media || legacy?.entities?.media || [];
  return media
    .map((item) => ({
      type: item.type === 'video' || item.type === 'animated_gif' ? 'video' : 'photo',
      url: item.media_url_https || item.media_url || null,
      altText: item.ext_alt_text || '',
    }))
    .filter((item) => item.url && item.url.startsWith('https://'))
    .slice(0, 4);
}

function extractTweetsFromTimeline(data, account, keywordTokensSet) {
  const tweets = [];
  const instructions = data?.data?.user?.result?.timeline?.timeline?.instructions
    || data?.data?.user?.result?.timeline_v2?.timeline?.instructions
    || [];

  for (const ins of instructions) {
    for (const entry of ins.entries || []) {
      const result = entry?.content?.itemContent?.tweet_results?.result;
      if (!result) continue;
      const tweet = result.tweet || result;
      const legacy = tweet.legacy;
      if (!legacy?.full_text) continue;
      if (legacy.retweeted_status_result || /^RT @/i.test(legacy.full_text)) continue;

      const id = tweet.rest_id || legacy.id_str;
      const created = new Date(legacy.created_at).toISOString();
      if (!isFresh(created)) continue;
      if (keywordTokensSet && !matchesKeywords(legacy.full_text, keywordTokensSet)) continue;

      tweets.push({
        id: `x-${id}`,
        text: legacy.full_text,
        author: {
          username: account.username,
          name: account.name,
          verified: true,
        },
        created_at: created,
        public_metrics: {
          like_count: legacy.favorite_count || 0,
          retweet_count: legacy.retweet_count || 0,
          reply_count: legacy.reply_count || 0,
        },
        url: `https://x.com/${account.username}/status/${id}`,
        media: extractMedia(legacy),
        feedSource: 'x',
      });
      if (tweets.length >= PER_PROFILE_LIMIT) return tweets;
    }
  }
  return tweets;
}

async function fetchXProfile(username, keywordTokensSet, strictMatch) {
  const resolved = await resolveUserId(username);
  if (!resolved?.id) return [];

  const url = gqlUrl('UserTweets', GQL_TWEETS, {
    userId: resolved.id,
    count: 30,
    includePromotedContent: true,
    withQuickPromoteEligibilityTweetFields: true,
    withVoice: true,
  }, FEATURES_TWEETS);

  const { status, body } = await apiRequest('GET', url);
  if (status === 401) {
    guestToken = null;
    await ensureGuestToken();
    return fetchXProfile(username, keywordTokensSet, strictMatch);
  }
  if (status !== 200) return [];

  const filterTokens = strictMatch ? keywordTokensSet : null;
  return extractTweetsFromTimeline(JSON.parse(body), {
    username: resolved.username || username,
    name: resolved.name || username,
  }, filterTokens);
}

async function fetchAllX(userQuery = '', contextTexts = []) {
  const cacheKey = `${userQuery || ''}|${contextTexts.length}`;
  if (xCache.data.length > 0 && xCache.query === cacheKey && Date.now() - xCache.ts < X_CACHE_MS) {
    return xCache.data;
  }

  const queries = buildQueries(userQuery);
  const strictMatch = Boolean((userQuery || '').trim());
  const tokens = strictMatch ? keywordTokens([userQuery.trim()]) : null;

  const mentionSets = await Promise.all(
    queries.map((q) => discoverMentionsFromGoogleNews(q).catch(() => []))
  );
  const mentionPool = [...new Set([
    ...extractMentions(userQuery, ...contextTexts),
    ...mentionSets.flat(),
  ])].slice(0, MAX_PROFILES);

  const seen = new Map();

  if (mentionPool.length === 0) {
    return xCache.data.length > 0 ? xCache.data : [];
  }

  try {
    await ensureGuestToken();
    for (const username of mentionPool) {
      try {
        const batch = await fetchXProfile(username, tokens, strictMatch);
        for (const item of batch) {
          if (!seen.has(item.id)) seen.set(item.id, item);
        }
      } catch {
        /* skip */
      }
      await sleep(FETCH_DELAY_MS);
    }
  } catch {
    if (xCache.data.length > 0) return xCache.data;
  }

  const data = [...seen.values()].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  if (data.length > 0) xCache = { ts: Date.now(), query: cacheKey, data };
  return data;
}

module.exports = { fetchAllX, X_MAX_AGE_MS };
