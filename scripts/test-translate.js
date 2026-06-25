const { translateOne } = require('../src/services/translate');

translateOne('OpenAI launches new model for AI startups').then((r) => console.log(r));
