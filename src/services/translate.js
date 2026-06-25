const https = require('https');

const cache = new Map();
const CACHE_MS = 24 * 60 * 60 * 1000;
const LANG_LABELS = { en: 'English', ja: '日语', ko: '韩语', fr: '法语', de: '德语', es: '西班牙语', auto: '外语' };

function detectLanguage(text) {
  const sample = text.slice(0, 400);
  const cjk = (sample.match(/[\u4e00-\u9fff]/g) || []).length;
  const kana = (sample.match(/[\u3040-\u30ff]/g) || []).length;
  const hangul = (sample.match(/[\uac00-\ud7af]/g) || []).length;
  const len = sample.replace(/\s+/g, '').length;
  if (len === 0) return null;
  if (cjk / len >= 0.2) return 'zh';
  if (kana / len >= 0.12) return 'ja';
  if (hangul / len >= 0.12) return 'ko';
  return 'en';
}

function needsTranslation(text) {
  const lang = detectLanguage(text);
  return lang !== null && lang !== 'zh';
}

function httpsRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request({
      hostname: u.hostname,
      path: u.pathname + u.search,
      method: options.method || 'GET',
      headers: options.headers || {},
      timeout: 15000,
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        if (res.statusCode >= 400) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        resolve(data);
      });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
    if (options.body) req.write(options.body);
    req.end();
  });
}

async function translateViaGoogle(text, from) {
  const sl = from === 'ja' ? 'ja' : from === 'ko' ? 'ko' : 'en';
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=zh-CN&dt=t&q=${encodeURIComponent(text)}`;
  const raw = await httpsRequest(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  const data = JSON.parse(raw);
  const parts = (data[0] || []).map((p) => p[0]).join('');
  return parts.trim() || null;
}

async function translateViaMyMemory(text, from) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${from}|zh-CN`;
  const raw = JSON.parse(await httpsRequest(url));
  return raw.responseData?.translatedText || null;
}

async function translateOne(text) {
  const trimmed = (text || '').trim().slice(0, 480);
  if (!trimmed) return null;

  const from = detectLanguage(trimmed);
  if (!from || from === 'zh') return null;

  const key = `${from}:${trimmed.slice(0, 120)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.ts < CACHE_MS) {
    return { textZh: hit.zh, translateFrom: from, translateFromLabel: LANG_LABELS[from] || from };
  }

  let zh = null;
  try {
    zh = await translateViaGoogle(trimmed, from);
  } catch {
    /* fallback */
  }
  if (!zh) {
    try {
      zh = await translateViaMyMemory(trimmed, from);
    } catch {
      return null;
    }
  }

  if (!zh || zh.toUpperCase() === trimmed.toUpperCase()) return null;

  cache.set(key, { zh, ts: Date.now() });
  return {
    textZh: zh,
    translateFrom: from,
    translateFromLabel: LANG_LABELS[from] || from,
  };
}

async function runPool(tasks, concurrency = 3) {
  const results = [];
  let i = 0;
  async function worker() {
    while (i < tasks.length) {
      const idx = i++;
      results[idx] = await tasks[idx]();
      await new Promise((r) => setTimeout(r, 80));
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
  return results;
}

async function translateItems(items, max = 60) {
  const out = [...items];
  const tasks = [];
  const indices = [];

  for (let i = 0; i < out.length && indices.length < max; i++) {
    const text = out[i].text?.split('\n')[0] || out[i].text || '';
    if (!needsTranslation(text)) continue;
    indices.push(i);
    tasks.push(async () => {
      try {
        return await translateOne(text);
      } catch {
        return null;
      }
    });
  }

  const translated = await runPool(tasks, 3);

  for (let j = 0; j < indices.length; j++) {
    const result = translated[j];
    if (result?.textZh) {
      out[indices[j]] = { ...out[indices[j]], ...result };
    }
  }

  return out;
}

module.exports = { translateItems, translateOne, needsTranslation, detectLanguage, LANG_LABELS };
