const https = require('https');
const fs = require('fs');

const PUBLIC_BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';

function req(method, path, headers = {}) {
  return new Promise((res, rej) => {
    const r = https.request({ hostname: 'api.x.com', path, method, headers: { Authorization: PUBLIC_BEARER, 'User-Agent': 'Mozilla/5.0', ...headers } }, (resp) => {
      let d = '';
      resp.on('data', (c) => (d += c));
      resp.on('end', () => res({ status: resp.statusCode, body: d }));
    });
    r.on('error', rej);
    r.end();
  });
}

(async () => {
  const g = await req('POST', '/1.1/guest/activate.json');
  const guest = JSON.parse(g.body).guest_token;
  const h = { 'x-guest-token': guest, 'x-twitter-active-user': 'yes' };
  const userId = '34713362'; // business
  const tvars = encodeURIComponent(JSON.stringify({ userId, count: 5, includePromotedContent: true, withQuickPromoteEligibilityTweetFields: true, withVoice: true }));
  const tfeat = encodeURIComponent(JSON.stringify({ rweb_tipjar_consumption_enabled: true, responsive_web_graphql_exclude_directive_enabled: true, verified_phone_label_enabled: false, creator_subscriptions_tweet_preview_api_enabled: true, responsive_web_graphql_timeline_navigation_enabled: true, responsive_web_graphql_skip_user_profile_image_extensions_enabled: false, communities_web_enable_tweet_community_results_fetch: true, c9s_tweet_anatomy_moderator_badge_enabled: true, articles_preview_enabled: true, responsive_web_edit_tweet_api_enabled: true, graphql_is_translatable_rweb_tweet_is_translatable_enabled: true, view_counts_everywhere_api_enabled: true, longform_notetweets_consumption_enabled: true, responsive_web_twitter_article_tweet_consumption_enabled: true, tweet_awards_web_tipping_enabled: false, creator_subscriptions_quote_tweet_preview_enabled: false, freedom_of_speech_not_reach_fetch_enabled: true, standardized_nudges_misinfo: true, tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true, rweb_video_timestamps_enabled: true, longform_notetweets_rich_text_read_enabled: true, longform_notetweets_inline_media_enabled: true, responsive_web_enhance_cards_enabled: false }));
  const t = await req('GET', `/graphql/E3opETHurmVJflFsUBVuUQ/UserTweets?variables=${tvars}&features=${tfeat}`, h);
  const data = JSON.parse(t.body);
  const paths = [
    data?.data?.user?.result?.timeline?.timeline?.instructions,
    data?.data?.user?.result?.timeline_v2?.timeline?.instructions,
  ];
  console.log('path0', paths[0]?.length, 'path1', paths[1]?.length);
  const ins = paths[0] || paths[1] || [];
  let count = 0;
  for (const i of ins) {
    for (const e of i.entries || []) {
      const legacy = e?.content?.itemContent?.tweet_results?.result?.legacy
        || e?.content?.itemContent?.tweet_results?.result?.tweet?.legacy;
      if (legacy?.full_text) {
        count++;
        console.log(count, legacy.created_at, legacy.full_text.slice(0, 50));
      }
    }
  }
  console.log('parsed', count);
})();
