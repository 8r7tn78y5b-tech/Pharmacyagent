const fs = require("node:fs");
const path = require("node:path");

const SITE_DIR = path.resolve(__dirname, "..");
const DATA_DIR = process.env.SHAIYAN_DATA_DIR
  ? path.resolve(process.env.SHAIYAN_DATA_DIR)
  : path.join(SITE_DIR, "data");
const DB_PATH = path.join(DATA_DIR, "shaiyan.sqlite");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const BOOTSTRAP_FILE = path.join(DATA_DIR, "bootstrap-admin.txt");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

module.exports = {
  SITE_DIR,
  DATA_DIR,
  DB_PATH,
  UPLOAD_DIR,
  BOOTSTRAP_FILE,
  HOST: process.env.HOST || "127.0.0.1",
  PORT: Number(process.env.PORT || 4173),
  PUBLIC_ACCESS: process.env.SHAIYAN_PUBLIC_ACCESS !== "0",
  SESSION_DAYS: Number(process.env.SHAIYAN_SESSION_DAYS || 7),
  MAX_UPLOAD_BYTES: Number(process.env.SHAIYAN_MAX_UPLOAD_BYTES || 50 * 1024 * 1024),
  SECURE_COOKIE: process.env.SHAIYAN_SECURE_COOKIE === "1",
  INTEGRATION_TIMEOUT_MS: Number(process.env.SHAIYAN_INTEGRATION_TIMEOUT_MS || 12000),
};
