const CATEGORIES = [
  {
    id: 'stocks',
    label: '股票',
    keywords: [
      'stock', 'stocks', 'equity', 'nasdaq', 'nyse', 's&p', 'dow', 'earnings',
      'ipo', 'dividend', 'bull', 'bear', 'market cap', 'pe ratio', 'valuation',
      '股票', '股市', 'A股', '港股', '美股', '涨停', '跌停', '财报', '估值',
      '牛市', '熊市', '分红', '券商', '基金', 'ETF', 'K线', '筹码',
    ],
  },
  {
    id: 'tech',
    label: '技术',
    keywords: [
      'programming', 'developer', 'software', 'code', 'api', 'database', 'cloud',
      'kubernetes', 'docker', 'javascript', 'python', 'rust', 'golang', 'react',
      'open source', 'github', 'architecture', 'backend', 'frontend', 'devops',
      '编程', '开发', '代码', '算法', '架构', '开源', '后端', '前端', '数据库',
      '云计算', '框架', '工程师', '技术栈', '部署', '性能优化',
    ],
  },
  {
    id: 'startup',
    label: '创业',
    keywords: [
      'startup', 'founder', 'entrepreneur', 'vc', 'venture', 'pitch', 'bootstrapped',
      'product-market fit', 'pmf', 'fundraising', 'seed', 'series a', 'growth',
      '创业', '创始人', '融资', '风投', '天使轮', '独角兽', '商业模式', 'PMF',
      '增长', '冷启动', '团队', '合伙人', '出海', 'SaaS',
    ],
  },
  {
    id: 'finance',
    label: '财经',
    keywords: [
      'finance', 'economy', 'inflation', 'fed', 'interest rate', 'gdp', 'macro',
      'bond', 'crypto', 'bitcoin', 'ethereum', 'defi', 'forex', 'trading',
      '财经', '经济', '通胀', '利率', '宏观', '债券', '加密', '比特币', '以太坊',
      '交易', '央行', '货币政策', '资产', '理财',
    ],
  },
  {
    id: 'ai',
    label: 'AI',
    keywords: [
      'ai', 'artificial intelligence', 'machine learning', 'llm', 'gpt', 'claude',
      'deep learning', 'neural', 'transformer', 'rag', 'agent', 'fine-tune',
      '人工智能', '大模型', '机器学习', '深度学习', '推理', '微调', '智能体',
      'prompt', '多模态', 'AGI', '生成式',
    ],
  },
  {
    id: 'product',
    label: '产品',
    keywords: [
      'product', 'ux', 'ui', 'design', 'user research', 'roadmap', 'feature',
      'pm', 'product manager', 'growth hack', 'retention', 'conversion',
      '产品', '用户体验', '交互', '设计', '需求', '迭代', '留存', '转化',
      'MVP', '用户研究', '产品经理', '功能',
    ],
  },
];

function scoreText(text, keywords) {
  const lower = text.toLowerCase();
  let score = 0;
  for (const kw of keywords) {
    const pattern = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const matches = lower.match(pattern);
    if (matches) score += matches.length;
  }
  return score;
}

function classify(text) {
  const scores = CATEGORIES.map((cat) => ({
    ...cat,
    score: scoreText(text, cat.keywords),
  })).sort((a, b) => b.score - a.score);

  const best = scores[0];
  if (!best || best.score === 0) {
    return { id: 'other', label: '其他', confidence: 0 };
  }

  const total = scores.reduce((sum, s) => sum + s.score, 0);
  const confidence = total > 0 ? Math.round((best.score / total) * 100) : 0;

  return { id: best.id, label: best.label, confidence };
}

function getCategories() {
  return CATEGORIES.map(({ id, label }) => ({ id, label }));
}

window.XClassifier = { classify, getCategories, CATEGORIES };
