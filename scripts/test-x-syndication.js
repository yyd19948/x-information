const https = require('https');

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } }, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => resolve(d));
    }).on('error', reject);
  });
}

function parseTwitterDate(s) {
  return new Date(s).toISOString();
}

function extractTweetsFromHtml(html, screenName) {
  const items = [];
  const seen = new Set();

  // Parse __NEXT_DATA__ timeline entries
  const nextMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (nextMatch) {
    try {
      const data = JSON.parse(nextMatch[1]);
      const entries = data?.props?.pageProps?.timeline?.entries || [];
      for (const entry of entries) {
        const tweet = entry?.content?.tweet;
        if (!tweet?.id_str && !tweet?.id) continue;
        const id = tweet.id_str || String(tweet.id);
        if (seen.has(id)) continue;
        seen.add(id);
        items.push({
          id,
          text: tweet.full_text || tweet.text || '',
          created_at: parseTwitterDate(tweet.created_at),
          metrics: {
            like_count: tweet.favorite_count || 0,
            retweet_count: tweet.retweet_count || 0,
            reply_count: tweet.reply_count || 0,
          },
          url: `https://x.com/${screenName}/status/${id}`,
        });
      }
    } catch (e) {
      console.error('NEXT parse error', e.message);
    }
  }

  // Fallback: regex scan for tweet objects in embedded JSON
  if (items.length === 0) {
    const re = /"entry_id":"tweet-(\d+)"[\s\S]*?"full_text":"((?:\\.|[^"\\])*)"/g;
    let m;
    while ((m = re.exec(html))) {
      const id = m[1];
      if (seen.has(id)) continue;
      seen.add(id);
      const text = JSON.parse(`"${m[2]}"`);
      items.push({
        id,
        text,
        created_at: new Date().toISOString(),
        metrics: { like_count: 0, retweet_count: 0, reply_count: 0 },
        url: `https://x.com/${screenName}/status/${id}`,
      });
    }
  }

  return items;
}

(async () => {
  const screenName = 'sama';
  const html = await get(`https://syndication.twitter.com/srv/timeline-profile/screen-name/${screenName}`);
  const tweets = extractTweetsFromHtml(html, screenName);
  console.log('count', tweets.length);
  console.log('sample', JSON.stringify(tweets.slice(0, 3), null, 2));
})();
