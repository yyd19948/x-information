const DEMO_TWEETS = [
  {
    id: 'demo-1',
    feedSource: 'x',
    text: 'Building in public: our SaaS hit $10k MRR in 6 months. Key lessons — (1) talk to 50 users before writing code (2) charge early (3) focus on one painful workflow. PMF is not a milestone, it is a continuous signal.',
    author: { username: 'founder_daily', name: 'Founder Daily', verified: true },
    created_at: new Date(Date.now() - 3600000).toISOString(),
    public_metrics: { like_count: 842, retweet_count: 156, reply_count: 47, quote_count: 23 },
  },
  {
    id: 'demo-2',
    feedSource: 'x',
    text: 'NVDA earnings beat but guidance matters more. Data center revenue +409% YoY. The real question: can hyperscaler capex sustain through 2026? My framework for evaluating AI infra stocks in a rate-cut cycle 🧵',
    author: { username: 'macro_lens', name: 'Macro Lens', verified: false },
    created_at: new Date(Date.now() - 7200000).toISOString(),
    public_metrics: { like_count: 1203, retweet_count: 289, reply_count: 91, quote_count: 44 },
  },
  {
    id: 'demo-3',
    feedSource: 'hackernews',
    text: 'RAG 不是万能药。我们在生产环境踩过的坑：1) chunk 策略比 embedding 模型更重要 2) 召回率 < 85% 时别急着上 Agent 3) 评测集要覆盖「用户真实问法」而不是 FAQ。附开源评测脚本链接 https://github.com/example/rag-eval',
    author: { username: 'ml_engineer_cn', name: 'HN · ml_engineer', verified: false },
    created_at: new Date(Date.now() - 10800000).toISOString(),
    public_metrics: { like_count: 567, retweet_count: 0, reply_count: 62, quote_count: 0 },
  },
  {
    id: 'demo-4',
    feedSource: 'x',
    text: 'gm fam 🚀🚀🚀 who is active?? drop your best alpha 👀',
    author: { username: 'crypto_degen', name: 'Crypto Degen', verified: false },
    created_at: new Date(Date.now() - 1800000).toISOString(),
    public_metrics: { like_count: 12, retweet_count: 1, reply_count: 8, quote_count: 0 },
  },
  {
    id: 'demo-5',
    feedSource: 'news',
    text: '产品设计复盘：我们把 onboarding 从 7 步砍到 3 步，7 日留存从 18% 提升到 34%。核心改动 — 延迟注册、模板预填、首屏只展示一个 CTA。A/B 跑了 3 周，样本 12k。',
    author: { username: 'product', name: '36氪', verified: false },
    created_at: new Date(Date.now() - 14400000).toISOString(),
    public_metrics: { like_count: 0, retweet_count: 0, reply_count: 0, quote_count: 0 },
  },
  {
    id: 'demo-6',
    feedSource: 'news',
    text: 'Fed holds rates steady. Dot plot suggests 2 cuts in 2025. Bond market pricing 75bp by year-end. Implications: growth stocks benefit if soft landing holds, but credit spreads still look tight vs historical recession entry.',
    author: { username: 'reuters', name: 'Reuters', verified: true },
    created_at: new Date(Date.now() - 21600000).toISOString(),
    public_metrics: { like_count: 0, retweet_count: 0, reply_count: 0, quote_count: 0 },
  },
  {
    id: 'demo-7',
    feedSource: 'x',
    text: 'lol this is crazy 🔥🔥🔥',
    author: { username: 'random_user', name: 'Random', verified: false },
    created_at: new Date(Date.now() - 900000).toISOString(),
    public_metrics: { like_count: 3, retweet_count: 0, reply_count: 1, quote_count: 0 },
  },
  {
    id: 'demo-8',
    feedSource: 'hackernews',
    text: 'Rust 异步编程实践：Tokio runtime 选型、backpressure 处理、以及我们在 10w QPS 网关上的 latency 优化路径。结论 — 先 profile 再换语言，别为了「快」牺牲团队 velocity。',
    author: { username: 'systems_dev', name: 'HN · systems_dev', verified: false },
    created_at: new Date(Date.now() - 25200000).toISOString(),
    public_metrics: { like_count: 678, retweet_count: 0, reply_count: 38, quote_count: 0 },
  },
  {
    id: 'demo-9',
    feedSource: 'x',
    text: 'FREE AIRDROP 🚀🚀🚀 100x GUARANTEED click the link DM me now!!!',
    author: { username: 'spam_bot', name: 'Spam', verified: false },
    created_at: new Date(Date.now() - 600000).toISOString(),
    public_metrics: { like_count: 2, retweet_count: 0, reply_count: 0, quote_count: 0 },
  },
  {
    id: 'demo-10',
    feedSource: 'reddit',
    text: 'A股复盘：今日北向净流入 42 亿，半导体板块领涨。我的选股框架 — 景气度 + 估值分位 + 机构持仓变化。关注存储周期拐点与设备国产替代两条主线，避免纯题材博弈。',
    author: { username: 'stocks', name: 'r/stocks', verified: false },
    created_at: new Date(Date.now() - 28800000).toISOString(),
    public_metrics: { like_count: 891, retweet_count: 0, reply_count: 73, quote_count: 0 },
  },
];

function normalizeTweet(raw) {
  const author = raw.author || {};
  return {
    id: raw.id,
    feedSource: raw.feedSource || 'x',
    text: raw.text,
    author: {
      username: author.username,
      name: author.name,
      verified: author.verified || false,
    },
    created_at: raw.created_at,
    public_metrics: raw.public_metrics || {},
    url: raw.url || (author.username ? `https://x.com/${author.username}/status/${raw.id}` : null),
  };
}

window.XDemoData = {
  tweets: DEMO_TWEETS.map(normalizeTweet),
};
