const fs = require('fs');
const path = require('path');

const SESSION_FILE = path.join(__dirname, '..', '..', 'x-session.local.json');

function readFileSessionFull() {
  try {
    if (!fs.existsSync(SESSION_FILE)) return null;
    return JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function readFileSession() {
  const data = readFileSessionFull();
  const authToken = data?.auth_token || data?.authToken;
  if (!authToken || !data?.ct0) return null;
  return { authToken, ct0: data.ct0 };
}

function getSession() {
  const fileSession = readFileSession();
  if (fileSession) return fileSession;

  if (process.env.X_AUTH_TOKEN && process.env.X_CT0) {
    return {
      authToken: process.env.X_AUTH_TOKEN.trim(),
      ct0: process.env.X_CT0.trim(),
    };
  }
  return null;
}

function isLoggedIn() {
  return Boolean(getSession());
}

function getXMode() {
  const envMode = (process.env.X_MODE || '').trim().toLowerCase();
  if (envMode === 'foryou' || envMode === 'discover') {
    return envMode;
  }
  const file = readFileSessionFull();
  if (file?.mode === 'foryou') return 'foryou';
  return 'discover';
}

function saveSession({ authToken, ct0, mode }) {
  const existing = readFileSessionFull() || {};
  const token = (authToken || process.env.X_AUTH_TOKEN || existing.authToken || '').trim();
  const csrf = (ct0 || process.env.X_CT0 || existing.ct0 || '').trim();
  const nextMode = mode === 'foryou' ? 'foryou' : (mode === 'discover' ? 'discover' : getXMode());

  if (nextMode === 'foryou' && (!token || !csrf)) {
    throw new Error('为你推荐模式需要 auth_token 与 ct0');
  }

  if (token && csrf) {
    fs.writeFileSync(
      SESSION_FILE,
      JSON.stringify({
        authToken: token,
        ct0: csrf,
        mode: nextMode,
        updatedAt: new Date().toISOString(),
      }, null, 2)
    );
    process.env.X_AUTH_TOKEN = token;
    process.env.X_CT0 = csrf;
  } else if (fs.existsSync(SESSION_FILE)) {
    fs.writeFileSync(
      SESSION_FILE,
      JSON.stringify({ ...existing, mode: nextMode, updatedAt: new Date().toISOString() }, null, 2)
    );
  }

  process.env.X_MODE = nextMode;
}

function clearSession() {
  if (fs.existsSync(SESSION_FILE)) fs.unlinkSync(SESSION_FILE);
  delete process.env.X_AUTH_TOKEN;
  delete process.env.X_CT0;
  process.env.X_MODE = 'discover';
}

function getStatus() {
  return {
    xMode: getXMode(),
    xLoggedIn: isLoggedIn(),
  };
}

module.exports = {
  getSession,
  isLoggedIn,
  getXMode,
  saveSession,
  clearSession,
  getStatus,
  SESSION_FILE,
};
