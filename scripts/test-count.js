const http = require('http');

const start = Date.now();
http.get('http://localhost:3001/api/tweets?minScore=28&limit=200', (res) => {
  let data = '';
  res.on('data', (c) => (data += c));
  res.on('end', () => {
    const json = JSON.parse(data);
    console.log('elapsed', ((Date.now() - start) / 1000).toFixed(0) + 's');
    console.log('total raw', json.meta?.total || '?', 'filtered', json.tweets?.length);
    console.log('breakdown', json.meta?.breakdown);
  });
}).on('error', console.error);
