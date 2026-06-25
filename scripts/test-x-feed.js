const { fetchAllX } = require('../src/services/x-feed');

fetchAllX('', ['@SpaceX @CNBC AI']).then((t) => {
  console.log('count', t.length);
  t.slice(0, 5).forEach((x) => console.log(`@${x.author.username}`, x.author.name, x.text.slice(0, 50)));
});
