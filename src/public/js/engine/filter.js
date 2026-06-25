const LOW_VALUE_PATTERNS = [
  /^(lol|lmao|haha|wow|nice|cool|🔥+|💯+|👀+|🚀+)$/i,
  /follow\s+(me|back|for)/i,
  /giveaway/i,
  /click\s+the\s+link/i,
  /dm\s+me/i,
  /^(gm|gn|good\s+morning|good\s+night)\b/i,
  /^\s*@\w+\s*$/,
];

const SPAM_PATTERNS = [
  /(free\s+money|100x|guaranteed\s+profit|not\s+financial\s+advice\s+but\s+buy)/i,
  /(airdrop|whitelist\s+spot)/i,
  /(🔥){3,}/,
  /(🚀){3,}/,
];

const HIGH_VALUE_SIGNALS = [
  { pattern: /https?:\/\/\S+/, weight: 8, label: '含链接' },
  { pattern: /\d+%|\$[\d,]+|\d+\.\d+[kmb]?/i, weight: 10, label: '含数据' },
  { pattern: /\b(because|therefore|however|analysis|insight|thread|🧵)\b/i, weight: 12, label: '分析型' },
  { pattern: /[。！？.!?].+[。！？.!?]/, weight: 8, label: '多句论述' },
  { pattern: /\b(step|framework|lesson|learned|takeaway|summary)\b/i, weight: 10, label: '方法论' },
  { pattern: /(首先|其次|总结|分析|原因|结论|框架|步骤)/, weight: 10, label: '结构化' },
  { pattern: /```|\bfunction\b|\bclass\b|\bimport\b/, weight: 8, label: '代码片段' },
];

function wordCount(text) {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return cjk > 0 ? Math.ceil(cjk / 2) + words : words;
}

function scoreTweet(tweet) {
  const text = tweet.text || '';
  const reasons = [];
  let score = 30;

  const wc = wordCount(text);
  const isHeadline = tweet.feedSource && tweet.feedSource !== 'x';
  if (wc < 8) {
    score -= isHeadline ? 10 : 25;
    reasons.push('内容过短');
  } else if (wc >= 20 && wc <= 120) {
    score += 15;
    reasons.push('篇幅适中');
  } else if (wc > 120) {
    score += 10;
    reasons.push('长文深度');
  }

  for (const p of LOW_VALUE_PATTERNS) {
    if (p.test(text.trim())) {
      score -= 30;
      reasons.push('低信息互动语');
      break;
    }
  }

  for (const p of SPAM_PATTERNS) {
    if (p.test(text)) {
      score -= 35;
      reasons.push('疑似营销/垃圾');
      break;
    }
  }

  for (const signal of HIGH_VALUE_SIGNALS) {
    if (signal.pattern.test(text)) {
      score += signal.weight;
      reasons.push(signal.label);
    }
  }

  const uniqueHashtags = new Set((text.match(/#\w+/g) || []).map((h) => h.toLowerCase()));
  if (uniqueHashtags.size > 4) {
    score -= 15;
    reasons.push('标签堆砌');
  }

  const mentionOnlyRatio = (text.match(/@\w+/g) || []).length / Math.max(wc, 1);
  if (mentionOnlyRatio > 0.5) {
    score -= 10;
    reasons.push('过多@提及');
  }

  const metrics = tweet.public_metrics || {};
  const engagement =
    (metrics.like_count || 0) +
    (metrics.retweet_count || 0) * 2 +
    (metrics.reply_count || 0) * 1.5 +
    (metrics.quote_count || 0) * 2;

  if (engagement >= 500) {
    score += 15;
    reasons.push('高互动');
  } else if (engagement >= 100) {
    score += 8;
    reasons.push('中等互动');
  } else if (engagement >= 20) {
    score += 4;
  }

  if (tweet.author?.verified) {
    score += 3;
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  return { score, reasons: [...new Set(reasons)] };
}

function filterTweets(tweets, minScore = 45) {
  return tweets
    .map((tweet) => {
      const { score, reasons } = scoreTweet(tweet);
      return { ...tweet, infoScore: score, scoreReasons: reasons };
    })
    .filter((t) => t.infoScore >= minScore)
    .sort((a, b) => b.infoScore - a.infoScore);
}

window.XFilter = { scoreTweet, filterTweets };
