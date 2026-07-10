const https = require('https');
const { classify } = require('./classifier');

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ITEMS_PER_REQUEST = 10;
const MAX_LLM_ITEMS = 30;
const scoreCache = new Map();

function isConfigured() {
  return Boolean(process.env.LLM_API_KEY);
}

function getConfig() {
  const baseUrl = process.env.LLM_BASE_URL || 'https://api.openai.com/v1';
  const base = new URL(baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
  return {
    hostname: base.hostname,
    path: `${base.pathname.replace(/\/$/, '')}/chat/completions`,
    protocol: base.protocol,
    apiKey: process.env.LLM_API_KEY,
    model: process.env.LLM_MODEL || 'gpt-4o-mini',
    maxTokens: parseInt(process.env.LLM_MAX_TOKENS, 10) || 1200,
    reasoningEffort: process.env.LLM_REASONING_EFFORT
      || ((process.env.LLM_MODEL || '').toLowerCase() === 'glm-5.2' ? 'low' : null),
  };
}

function requestJson(config, payload) {
  const body = JSON.stringify(payload);
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: config.hostname,
      path: config.path,
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
      timeout: 45000,
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(`LLM 请求失败 (${res.statusCode}): ${data.slice(0, 200)}`));
          return;
        }
        try {
          resolve(JSON.parse(data));
        } catch {
          reject(new Error('LLM 返回了无效 JSON'));
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('LLM 请求超时')));
    req.write(body);
    req.end();
  });
}

function extractJson(text) {
  const clean = (text || '').trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const start = clean.indexOf('[');
  const end = clean.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('LLM 未返回评分数组');
  }
  const json = clean.slice(start, end + 1);
  try {
    return JSON.parse(json);
  } catch (parseError) {
    // 某些兼容 OpenAI 的模型会在中文理由里输出未转义的引号。
    // 仍可安全提取 id 与 score，避免一条格式问题让整批评分失效。
    const results = [];
    const parts = json.split(/\{(?=\s*"id"\s*:)/);
    for (const part of parts) {
      const id = part.match(/"id"\s*:\s*"([^"]+)"/)?.[1];
      const score = part.match(/"score"\s*:\s*(\d{1,3})/)?.[1];
      if (!id || score == null) continue;
      const category = part.match(/"category"\s*:\s*"([^"]+)"/)?.[1];
      results.push({
        id,
        score: Number(score),
        category,
        reasons: ['大模型评估'],
        summary: '',
      });
    }
    if (results.length > 0) return results;
    throw parseError;
  }
}

function buildPrompt(items) {
  return `你是高价值信息筛选编辑。请评估下列 X 帖子的信息价值，而不是受作者知名度、情绪或互动量影响。

评分标准：
- 85–100：有原创洞见、可信数据/一手信息、明确分析或可执行方法。
- 65–84：有实质事实、重要新闻、清晰观点或有效经验。
- 40–64：普通观点、泛泛新闻摘要或上下文不足。
- 0–39：广告、喊单、情绪互动、空洞观点、重复搬运或明显低质内容。

返回严格 JSON 数组，顺序可任意。每项格式：
{"id":"原始id","score":0到100整数,"category":"stocks|tech|startup|finance|ai|product|other","reasons":["最多2条简短中文理由"],"summary":"不超过40字的中文价值判断"}

帖子：
${JSON.stringify(items.map((item) => ({
  id: item.id,
  source: item.feedSource,
  author: item.author?.username,
  text: (item.text || '').slice(0, 1200),
})))}`;
}

async function scoreBatch(items) {
  const config = getConfig();
  const payload = {
    model: config.model,
    temperature: 0.1,
    max_tokens: config.maxTokens,
    messages: [
      { role: 'system', content: '你只输出合法 JSON，不要使用 Markdown。' },
      { role: 'user', content: buildPrompt(items) },
    ],
  };
  if (config.reasoningEffort) payload.reasoning_effort = config.reasoningEffort;

  const response = await requestJson(config, payload);
  const text = response.choices?.[0]?.message?.content;
  const results = extractJson(text);
  const validIds = new Set(items.map((item) => item.id));
  const byId = new Map();

  for (const result of results) {
    if (!validIds.has(result?.id)) continue;
    const score = Number(result.score);
    if (!Number.isFinite(score)) continue;
    byId.set(result.id, {
      score: Math.max(0, Math.min(100, Math.round(score))),
      category: result.category,
      reasons: Array.isArray(result.reasons)
        ? result.reasons.filter((reason) => typeof reason === 'string').slice(0, 2)
        : [],
      summary: typeof result.summary === 'string' ? result.summary.slice(0, 80) : '',
    });
  }
  return byId;
}

function applyScore(item, result) {
  const fallbackCategory = classify(item.text);
  const category = ['stocks', 'tech', 'startup', 'finance', 'ai', 'product', 'other'].includes(result.category)
    ? { ...fallbackCategory, id: result.category }
    : fallbackCategory;

  return {
    ...item,
    infoScore: result.score,
    scoreReasons: result.reasons.length ? result.reasons : ['大模型评估'],
    scoreSummary: result.summary,
    category,
    scoreSource: 'llm',
  };
}

async function scoreTweetsWithLlm(items) {
  if (!isConfigured() || items.length === 0) {
    return { items, used: false, error: null };
  }

  const now = Date.now();
  const output = [...items];
  const pending = [];
  const indexes = [];

  // 登录 X「为你推荐」模式下，优先让模型评估 X 帖子，避免被其他源占满配额。
  const orderedIndexes = [
    ...output.map((item, index) => ({ item, index }))
      .filter(({ item }) => item.feedSource === 'x')
      .map(({ index }) => index),
    ...output.map((item, index) => ({ item, index }))
      .filter(({ item }) => item.feedSource !== 'x')
      .map(({ index }) => index),
  ];

  for (const index of orderedIndexes) {
    if (pending.length >= MAX_LLM_ITEMS) break;
    const item = output[index];
    const cached = scoreCache.get(item.id);
    if (cached && now - cached.ts < CACHE_TTL_MS) {
      output[index] = applyScore(item, cached.result);
      continue;
    }
    pending.push(item);
    indexes.push(index);
  }

  try {
    for (let start = 0; start < pending.length; start += MAX_ITEMS_PER_REQUEST) {
      const batch = pending.slice(start, start + MAX_ITEMS_PER_REQUEST);
      const scores = await scoreBatch(batch);
      for (let offset = 0; offset < batch.length; offset++) {
        const item = batch[offset];
        const result = scores.get(item.id);
        if (!result) continue;
        scoreCache.set(item.id, { ts: now, result });
        output[indexes[start + offset]] = applyScore(item, result);
      }
    }
    return { items: output, used: true, error: null };
  } catch (err) {
    return { items, used: false, error: err.message };
  }
}

module.exports = { isConfigured, scoreTweetsWithLlm };
