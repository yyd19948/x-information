const http = require('http');

const start = Date.now();
http.get('http://localhost:3001/api/tweets?minScore=38', (res) => {
  let data = '';
  res.on('data', (c) => (data += c));
  res.on('end', () => {
    const json = JSON.parse(data);
    console.log('elapsed', ((Date.now() - start) / 1000).toFixed(1) + 's');
    console.log('breakdown', json.meta?.breakdown);
    console.log('total tweets', json.tweets?.length);
    const xTweets = (json.tweets || []).filter((t) => t.feedSource === 'x');
    console.log('x tweets', xTweets.length);
    if (xTweets[0]) {
      console.log('sample x:', xTweets[0].author.name, xTweets[0].text.slice(0, 80));
    }
  });
}).on('error', (e) => console.error(e));
