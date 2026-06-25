const https = require('https');

const PUBLIC_BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';

function request(method, url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request({
      hostname: u.hostname,
      path: u.pathname + u.search,
      method,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Authorization: PUBLIC_BEARER,
        'x-twitter-active-user': 'yes',
        'x-twitter-client-language': 'en',
        ...headers,
      },
    }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    req.end();
  });
}

function gqlUrl(op, hash, variables, features) {
  const params = new URLSearchParams({
    variables: JSON.stringify(variables),
    features: JSON.stringify(features),
  });
  return `https://api.x.com/graphql/${hash}/${op}?${params}`;
}

const FEATURES_SEARCH = {
  rweb_video_screen_enabled: false,
  rweb_cashtags_enabled: true,
  profile_label_improvements_pcf_label_in_post_enabled: true,
  responsive_web_profile_redirect_enabled: false,
  rweb_tipjar_consumption_enabled: true,
  verified_phone_label_enabled: false,
  creator_subscriptions_tweet_preview_api_enabled: true,
  responsive_web_graphql_timeline_navigation_enabled: true,
  responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
  premium_content_api_read_enabled: true,
  communities_web_enable_tweet_community_results_fetch: true,
  c9s_tweet_anatomy_moderator_badge_enabled: true,
  responsive_web_grok_analyze_button_fetch_trends_enabled: false,
  responsive_web_grok_analyze_post_followups_enabled: false,
  rweb_cashtags_composer_attachment_enabled: true,
  responsive_web_jetfuel_frame: false,
  responsive_web_grok_share_attachment_enabled: false,
  responsive_web_grok_annotations_enabled: false,
  articles_preview_enabled: true,
  responsive_web_edit_tweet_api_enabled: true,
  rweb_conversational_replies_downvote_enabled: false,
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

function parseSearch(data) {
  const tweets = [];
  const instructions = data?.data?.search_by_raw_query?.search_timeline?.timeline?.instructions || [];
  for (const ins of instructions) {
    for (const entry of ins.entries || []) {
      const result = entry?.content?.itemContent?.tweet_results?.result;
      if (!result) continue;
      const tweet = result.tweet || result;
      const legacy = tweet.legacy;
      const user = tweet.core?.user_results?.result?.legacy
        || result.core?.user_results?.result?.legacy;
      if (!legacy?.full_text) continue;
      tweets.push({ text: legacy.full_text.slice(0, 80), user: user?.screen_name, name: user?.name });
    }
  }
  return tweets;
}

(async () => {
  const g = await request('POST', 'https://api.x.com/1.1/guest/activate.json');
  const guestToken = JSON.parse(g.body).guest_token;
  const headers = { 'x-guest-token': guestToken };

  const queries = [
    { rawQuery: 'AI startup -is:retweet lang:en', product: 'Latest' },
    { rawQuery: 'AI startup -is:retweet lang:en', product: 'Top' },
    { rawQuery: '(AI OR startup) min_faves:10 -is:retweet', product: 'Latest' },
  ];

  for (const q of queries) {
    const url = gqlUrl('SearchTimeline', 'Bcw3RzK-PatNAmbnw54hFw', {
      rawQuery: q.rawQuery,
      count: 20,
      querySource: 'typed_query',
      product: q.product,
    }, FEATURES_SEARCH);
    const r = await request('GET', url, headers);
    console.log('\nquery', q.rawQuery, q.product, '->', r.status);
    if (r.status === 200) {
      const tweets = parseSearch(JSON.parse(r.body));
      console.log('count', tweets.length, tweets[0]);
    } else {
      console.log(r.body.slice(0, 200));
    }
  }
})();
