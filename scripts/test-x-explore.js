const https = require('https');

const PUBLIC_BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';

const FEATURES_EXPLORE = {
  rweb_video_screen_enabled: false,
  profile_label_improvements_pcf_label_in_post_enabled: true,
  responsive_web_profile_redirect_enabled: false,
  rweb_tipjar_consumption_enabled: true,
  verified_phone_label_enabled: false,
  responsive_web_graphql_timeline_navigation_enabled: true,
  rweb_cashtags_enabled: true,
  responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
  creator_subscriptions_tweet_preview_api_enabled: true,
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
  content_disclosure_indicator_enabled: false,
  content_disclosure_ai_generated_indicator_enabled: false,
  responsive_web_grok_show_grok_translated_post: false,
  responsive_web_grok_analysis_button_from_backend: false,
  post_ctas_fetch_enabled: false,
  freedom_of_speech_not_reach_fetch_enabled: true,
  standardized_nudges_misinfo: true,
  tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
  longform_notetweets_rich_text_read_enabled: true,
  longform_notetweets_inline_media_enabled: true,
  responsive_web_grok_image_annotation_enabled: false,
  responsive_web_grok_imagine_annotation_enabled: false,
  responsive_web_grok_community_note_auto_translation_is_enabled: false,
  responsive_web_enhance_cards_enabled: false,
};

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
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => resolve({ status: res.statusCode, body: d }));
    });
    req.on('error', reject);
    req.end();
  });
}

function gql(op, hash, variables) {
  const params = new URLSearchParams({
    variables: JSON.stringify(variables),
    features: JSON.stringify(FEATURES_EXPLORE),
  });
  return `https://api.x.com/graphql/${hash}/${op}?${params}`;
}

(async () => {
  const g = await request('POST', 'https://api.x.com/1.1/guest/activate.json');
  const guest = JSON.parse(g.body).guest_token;
  const h = { 'x-guest-token': guest };

  const tests = [
    ['ExploreSidebar', 'phr45Pnu6paVrBLOf--r2Q', { includeTweetImpressions: true, includeHashtags: true, includeNews: true, includeTrending: true }],
    ['ExplorePage', 'elraodd34g1mfp4Y5nEhTA', { cursor: null, includePromotedContent: false }],
    ['ExplorePage', 'elraodd34g1mfp4Y5nEhTA', { cursor: '', includePromotedContent: false, includeHashtags: true, includeNews: true, includeTrending: true }],
  ];

  for (const [op, hash, vars] of tests) {
    const r = await request('GET', gql(op, hash, vars), h);
    console.log(op, JSON.stringify(vars).slice(0, 60), '->', r.status, r.body.length);
    if (r.status === 200) {
      const trends = [...r.body.matchAll(/"name":"([^"]+)"/g)].slice(0, 5).map((m) => m[1]);
      const texts = [...r.body.matchAll(/"full_text":"((?:\\.|[^"\\]){20,80})"/g)].slice(0, 3);
      console.log(' trends', trends);
      texts.forEach((t) => console.log(' tweet', JSON.parse(`"${t[1]}"`)));
    }
  }
})();
