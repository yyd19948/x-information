const https = require('https');
const { getQueryId, refreshQueryIds } = require('./x-query-ids');
const { getSession, isLoggedIn, getXMode } = require('./x-session');

const PUBLIC_BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
const X_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const X_CACHE_MS = 3 * 60 * 1000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const FEATURES_HOME = {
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
  responsive_web_twitter_blue_verified_badge_is_enabled: true,
  responsive_web_grok_annotations_enabled: false,
};

let forYouCache = { ts: 0, query: '', data: [] };
const repliesCache = new Map();

function isFresh(iso) {
  return Date.now() - new Date(iso).getTime() <= X_MAX_AGE_MS;
}

function authRequest(url, session) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request({
      hostname: u.hostname,
      path: u.pathname + u.search,
      method: 'GET',
      headers: {
        'User-Agent': UA,
        Authorization: PUBLIC_BEARER,
        Cookie: `auth_token=${session.authToken}; ct0=${session.ct0}`,
        'x-csrf-token': session.ct0,
        'x-twitter-auth-type': 'OAuth2Session',
        'x-twitter-active-user': 'yes',
        'x-twitter-client-language': 'zh-cn',
        accept: '*/*',
        referer: 'https://x.com/home',
      },
      timeout: 30000,
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.end();
  });
}

function gqlUrl(queryId, operation, variables, features) {
  const params = new URLSearchParams({
    variables: JSON.stringify(variables),
    features: JSON.stringify(features),
  });
  return `https://x.com/i/api/graphql/${queryId}/${operation}?${params}`;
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

function parseTweetResult(result) {
  const tweet = result.tweet || result;
  const legacy = tweet.legacy;
  if (!legacy?.full_text) return null;
  if (legacy.retweeted_status_result || /^RT @/i.test(legacy.full_text)) return null;

  const userResult = tweet.core?.user_results?.result || result.core?.user_results?.result;
  const user = userResult?.legacy || {};
  // X 新版首页响应把用户名和显示名放进 user.core，而非 legacy。
  const userCore = userResult?.core || {};
  const username = user.screen_name || userCore.screen_name;
  const name = user.name || userCore.name || username;
  if (!username) return null;

  const id = tweet.rest_id || legacy.id_str;
  const created = new Date(legacy.created_at).toISOString();
  if (!isFresh(created)) return null;

  const verified = Boolean(
    user.verified
    || userResult?.is_blue_verified
    || userResult?.verification?.verified
  );

  return {
    id: `x-${id}`,
    text: legacy.full_text,
    author: {
      username,
      name,
      verified,
    },
    created_at: created,
    public_metrics: {
      like_count: legacy.favorite_count || 0,
      retweet_count: legacy.retweet_count || 0,
      reply_count: legacy.reply_count || 0,
    },
    url: `https://x.com/${username}/status/${id}`,
    media: extractMedia(legacy),
    feedSource: 'x',
    xSource: 'foryou',
  };
}

function extractFromHomeTimeline(data) {
  const tweets = [];
  const instructions = data?.data?.home?.home_timeline_urt?.instructions || [];

  for (const ins of instructions) {
    for (const entry of ins.entries || []) {
      const entryId = entry.entryId || '';
      if (entryId.includes('cursor') || entryId.includes('who-to-follow') || entryId.includes('promoted')) {
        continue;
      }
      const result = entry?.content?.itemContent?.tweet_results?.result;
      if (!result) continue;
      const parsed = parseTweetResult(result);
      if (parsed) tweets.push(parsed);
    }
  }
  return tweets;
}

function extractReplyResults(data, focalTweetId) {
  const instructions = data?.data?.threaded_conversation_with_injections_v2?.instructions
    || data?.data?.threaded_conversation_with_injections?.instructions
    || [];
  const replies = [];
  const seen = new Set();

  for (const instruction of instructions) {
    for (const entry of instruction.entries || []) {
      const itemContents = [
        entry?.content?.itemContent,
        ...(entry?.content?.items || []).map((item) => item?.item?.itemContent || item?.itemContent),
      ].filter(Boolean);

      for (const itemContent of itemContents) {
        const result = itemContent?.tweet_results?.result;
        const parsed = result ? parseTweetResult(result) : null;
        if (!parsed || parsed.id === `x-${focalTweetId}` || seen.has(parsed.id)) continue;
        seen.add(parsed.id);
        replies.push(parsed);
        if (replies.length >= 20) return replies;
      }
    }
  }
  return replies;
}

async function fetchHomeTimelineOnce(session, count = 40) {
  let queryId = await getQueryId('HomeTimeline');
  const variables = {
    count,
    includePromotedContent: true,
    latestControlAvailable: true,
    requestContext: 'launch',
    withCommunity: true,
  };

  let url = gqlUrl(queryId, 'HomeTimeline', variables, FEATURES_HOME);
  let { status, body } = await authRequest(url, session);

  if (status === 404) {
    const ids = await refreshQueryIds();
    queryId = ids.HomeTimeline || queryId;
    url = gqlUrl(queryId, 'HomeTimeline', variables, FEATURES_HOME);
    ({ status, body } = await authRequest(url, session));
  }

  if (status === 401 || status === 403) {
    throw new Error('X 登录已失效，请重新填写 auth_token 和 ct0');
  }
  if (status !== 200) {
    throw new Error(`X 为你推荐请求失败 (${status})`);
  }

  const json = JSON.parse(body);
  if (json.errors?.length) {
    const msg = json.errors.map((e) => e.message).join('; ');
    throw new Error(msg || 'X API 返回错误');
  }

  return extractFromHomeTimeline(json);
}

async function fetchTweetReplies(tweetId) {
  if (!isLoggedIn()) throw new Error('未找到本地 X 登录凭证');
  const id = String(tweetId || '').replace(/^x-/, '');
  if (!/^\d+$/.test(id)) throw new Error('无效的帖子 ID');

  const cached = repliesCache.get(id);
  if (cached && Date.now() - cached.ts < X_CACHE_MS) return cached.data;

  const session = getSession();
  let queryId = await getQueryId('TweetDetail');
  if (!queryId) throw new Error('无法获取 X 评论查询配置，请稍后重试');

  const variables = {
    focalTweetId: id,
    referrer: 'tweet',
    with_rux_injections: false,
    includePromotedContent: false,
    withCommunity: true,
    withQuickPromoteEligibilityTweetFields: true,
    withBirdwatchNotes: true,
    withVoice: true,
  };
  let url = gqlUrl(queryId, 'TweetDetail', variables, FEATURES_HOME);
  let { status, body } = await authRequest(url, session);

  if (status === 404) {
    const ids = await refreshQueryIds();
    queryId = ids.TweetDetail || queryId;
    url = gqlUrl(queryId, 'TweetDetail', variables, FEATURES_HOME);
    ({ status, body } = await authRequest(url, session));
  }
  if (status === 401 || status === 403) {
    throw new Error('X 登录已失效，请更新本地 x-session.local.json');
  }
  if (status !== 200) throw new Error(`X 评论请求失败 (${status})`);

  const json = JSON.parse(body);
  if (json.errors?.length) {
    throw new Error(json.errors.map((error) => error.message).join('; ') || 'X 评论请求失败');
  }
  const replies = extractReplyResults(json, id);
  repliesCache.set(id, { ts: Date.now(), data: replies });
  return replies;
}

async function fetchForYouX(userQuery = '') {
  if (getXMode() !== 'foryou' || !isLoggedIn()) return [];

  const cacheKey = userQuery || '';
  if (
    forYouCache.data.length > 0
    && forYouCache.query === cacheKey
    && Date.now() - forYouCache.ts < X_CACHE_MS
  ) {
    return forYouCache.data;
  }

  const session = getSession();
  const tweets = await fetchHomeTimelineOnce(session, 50);

  const sorted = tweets.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  if (sorted.length > 0) {
    forYouCache = { ts: Date.now(), query: cacheKey, data: sorted };
  }
  return sorted;
}

module.exports = {
  fetchForYouX,
  fetchHomeTimelineOnce,
  fetchTweetReplies,
  isLoggedIn,
  getXMode,
  X_MAX_AGE_MS,
};
