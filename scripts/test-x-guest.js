const https = require('https');

const PUBLIC_BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';

function request(method, url, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const opts = {
      hostname: u.hostname,
      path: u.pathname + u.search,
      method,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        ...headers,
      },
    };
    const req = https.request(opts, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function getGuestToken() {
  const r = await request('POST', 'https://api.x.com/1.1/guest/activate.json', {
    Authorization: PUBLIC_BEARER,
  });
  console.log('guest activate', r.status, r.body.slice(0, 200));
  return JSON.parse(r.body).guest_token;
}

async function getUserId(screenName, guestToken) {
  const vars = encodeURIComponent(JSON.stringify({ screen_name: screenName, withSafetyModeUserFields: true }));
  const features = encodeURIComponent(JSON.stringify({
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
  }));
  const url = `https://api.x.com/graphql/-oaLodhGbbnzJBACb1kk2Q/UserByScreenName?variables=${vars}&features=${features}`;
  const r = await request('GET', url, {
    Authorization: PUBLIC_BEARER,
    'x-guest-token': guestToken,
    'x-twitter-active-user': 'yes',
    'x-twitter-client-language': 'en',
  });
  console.log('user lookup', r.status, r.body.slice(0, 300));
  const data = JSON.parse(r.body);
  return data?.data?.user?.result?.rest_id;
}

async function getUserTweets(userId, screenName, guestToken) {
  const vars = encodeURIComponent(JSON.stringify({
    userId,
    count: 20,
    includePromotedContent: true,
    withQuickPromoteEligibilityTweetFields: true,
    withVoice: true,
  }));
  const features = encodeURIComponent(JSON.stringify({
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
  }));
  const url = `https://api.x.com/graphql/E3opETHurmVJflFsUBVuUQ/UserTweets?variables=${vars}&features=${features}`;
  const r = await request('GET', url, {
    Authorization: PUBLIC_BEARER,
    'x-guest-token': guestToken,
    'x-twitter-active-user': 'yes',
    'x-twitter-client-language': 'en',
  });
  console.log('tweets', r.status, r.body.slice(0, 400));
  if (r.status !== 200) return [];
  const data = JSON.parse(r.body);
  const instructions = data?.data?.user?.result?.timeline_v2?.timeline?.instructions
    || data?.data?.user?.result?.timeline?.timeline?.instructions
    || [];
  const tweets = [];
  for (const ins of instructions) {
    for (const entry of ins.entries || []) {
      const result = entry?.content?.itemContent?.tweet_results?.result;
      const legacy = result?.legacy || result?.tweet?.legacy;
      if (!legacy?.full_text) continue;
      tweets.push({ text: legacy.full_text.slice(0, 80), created: legacy.created_at });
    }
  }
  return tweets;
}

(async () => {
  try {
    const guest = await getGuestToken();
    const userId = await getUserId('business', guest);
    console.log('userId', userId);
    if (userId) {
      const tweets = await getUserTweets(userId, 'business', guest);
      console.log('tweet count', tweets.length, tweets[0]);
    }
  } catch (e) {
    console.error('ERR', e);
  }
})();
