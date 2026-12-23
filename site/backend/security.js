const crypto = require("node:crypto");
const config = require("./config");

const COOKIE_NAME = "shaiyan_session";
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function nowIso() {
  return new Date().toISOString();
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(String(password), salt, 64, SCRYPT_OPTIONS).toString("hex");
  return { hash, salt };
}

function verifyPassword(password, salt, expectedHash) {
  const actual = crypto.scryptSync(String(password), salt, 64, SCRYPT_OPTIONS);
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function validatePassword(password) {
  const value = String(password || "");
  if (value.length < 10) return "密码至少需要 10 个字符";
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) return "密码必须同时包含字母和数字";
  return "";
}

function randomId(prefix = "") {
  return `${prefix}${crypto.randomUUID()}`;
}

function tokenHash(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function parseCookies(header = "") {
  const result = {};
  for (const part of String(header).split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(value);
    } catch {
      result[key] = value;
    }
  }
  return result;
}

function sessionCookie(token, maxAgeSeconds) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, maxAgeSeconds)}`,
  ];
  if (config.SECURE_COOKIE) parts.push("Secure");
  return parts.join("; ");
}

function createSession(db, userId, req) {
  const token = crypto.randomBytes(32).toString("base64url");
  const createdAt = nowIso();
  const expires = new Date(Date.now() + config.SESSION_DAYS * 86400 * 1000);
  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    tokenHash(token),
    userId,
    createdAt,
    expires.toISOString(),
    String(req.socket?.remoteAddress || ""),
    String(req.headers["user-agent"] || "").slice(0, 300),
  );
  return { token, expiresAt: expires.toISOString() };
}

function getSession(db, req) {
  const cookies = parseCookies(req.headers.cookie || "");
  const token = cookies[COOKIE_NAME];
  if (!token) return null;
  const hash = tokenHash(token);
  const row = db
    .prepare(
      `SELECT s.token_hash, s.expires_at, u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`,
    )
    .get(hash, nowIso());
  if (!row) return null;
  return {
    tokenHash: hash,
    user: publicUser(row),
    expiresAt: row.expires_at,
  };
}

function deleteSession(db, req) {
  const cookies = parseCookies(req.headers.cookie || "");
  const token = cookies[COOKIE_NAME];
  if (token) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash(token));
  }
}

function deleteUserSessions(db, userId) {
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
}

function purgeExpiredSessions(db) {
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(nowIso());
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    email: row.email || "",
    role: row.role,
    active: Boolean(row.active),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at || null,
  };
}

module.exports = {
  COOKIE_NAME,
  nowIso,
  hashPassword,
  verifyPassword,
  validatePassword,
  randomId,
  sessionCookie,
  createSession,
  getSession,
  deleteSession,
  deleteUserSessions,
  purgeExpiredSessions,
  publicUser,
};
