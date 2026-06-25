const https = require('https');

const PUBLIC_BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
const HASHES = [
  'gkQ8qyv2kiYqDE80SMH67Q',
  'lZ0VUH-djv-TzbZ7e16_Pw',
  'G3KbgXODmiAhvSelMK56BQ',
  'a8-Uttd8SEWG_GGd_u-R5w',
  '9f8Z9MhIHfaKtML5qkfPGQ',
  'b9L9b8Z7KqJqJqJqJqJqJq',
  'h4wETx7lFBrSWXr6vVco0Q',
  'nK1U4ULVO59uwPXd0yu0cA',
  'flaR-PUMshxFWZWPNpq4zA',
  'q-0Qasx5i2YBhCdgLo8vbQ',
];

const FEATURES = {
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

let guestToken;

function request(method, url, headers, body) {
  return new Promise((res, rej) => {
    const u = new URL(url);
    const req = https.request({
      hostname: u.hostname,
      path: u.pathname + u.search,
      method,
      headers: { 'User-Agent': 'Mozilla/5.0', Authorization: PUBLIC_BEARER, ...headers },
    }, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => res({ status: r.statusCode, body: d }));
    });
    req.on('error', rej);
    if (body) req.write(body);
    req.end();
  });
}

(async () => {
  const g = await request('POST', 'https://api.x.com/1.1/guest/activate.json');
  guestToken = JSON.parse(g.body).guest_token;
  const rawQuery = 'AI startup -is:retweet lang:en';
  const vars = encodeURIComponent(JSON.stringify({ rawQuery, count: 10, querySource: 'typed_query', product: 'Latest' }));
  const features = encodeURIComponent(JSON.stringify(FEATURES));
  for (const hash of HASHES) {
    const url = `https://api.x.com/graphql/${hash}/SearchTimeline?variables=${vars}&features=${features}`;
    const r = await request('GET', url, { 'x-guest-token': guestToken, 'x-twitter-active-user': 'yes' });
    const hasSearch = r.body.includes('search_by_raw_query') || r.body.includes('full_text');
    console.log(hash, r.status, hasSearch, r.body.slice(0, 80).replace(/\n/g, ' '));
    await new Promise((x) => setTimeout(x, 300));
  }
})();
