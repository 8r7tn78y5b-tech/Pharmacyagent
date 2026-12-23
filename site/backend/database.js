const fs = require("node:fs");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const config = require("./config");
const { hashPassword, nowIso, randomId, purgeExpiredSessions } = require("./security");

function openDatabase() {
  const db = new DatabaseSync(config.DB_PATH);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA busy_timeout = 5000");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      display_name TEXT NOT NULL,
      email TEXT,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('researcher', 'expert_admin')),
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      ip TEXT,
      user_agent TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      target_accession TEXT NOT NULL,
      target_id TEXT,
      target_name TEXT NOT NULL,
      gene_name TEXT,
      organism TEXT NOT NULL,
      target_length INTEGER,
      target_snapshot_json TEXT NOT NULL,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      structure_id TEXT,
      structure_confirmed_by TEXT REFERENCES users(id),
      structure_confirmed_at TEXT,
      pocket_label TEXT,
      pocket_residues TEXT,
      pocket_note TEXT,
      pocket_source TEXT DEFAULT 'manual_record',
      pocket_confirmed_by TEXT REFERENCES users(id),
      pocket_confirmed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_projects_updated ON projects(updated_at DESC);

    CREATE TABLE IF NOT EXISTS structures (
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      structure_id TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL,
      method TEXT,
      resolution TEXT,
      grade TEXT NOT NULL,
      grade_label TEXT NOT NULL,
      title TEXT,
      chains TEXT,
      coverage TEXT,
      ligands TEXT,
      url TEXT,
      note TEXT,
      metadata_json TEXT,
      fetched_at TEXT NOT NULL,
      PRIMARY KEY (project_id, structure_id)
    );
    CREATE INDEX IF NOT EXISTS idx_structures_project ON structures(project_id, position);

    CREATE TABLE IF NOT EXISTS files (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL UNIQUE,
      mime_type TEXT,
      size INTEGER NOT NULL,
      sha256 TEXT NOT NULL,
      uploaded_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_files_project ON files(project_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id),
      action TEXT NOT NULL,
      details_json TEXT,
      created_at TEXT NOT NULL,
      ip TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_audit_project ON audit_logs(project_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS manual_screening_jobs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      platform TEXT NOT NULL DEFAULT 'drugclip',
      external_job_id TEXT,
      job_name TEXT NOT NULL,
      molecule_library TEXT NOT NULL DEFAULT 'Drug The Whole Genome',
      screening_model TEXT NOT NULL,
      top_k INTEGER,
      status TEXT NOT NULL CHECK (status IN ('prepared', 'submitted', 'validated', 'rejected')),
      notes TEXT,
      material_manifest_file_id TEXT REFERENCES files(id),
      export_file_id TEXT REFERENCES files(id),
      export_sha256 TEXT,
      row_count INTEGER,
      valid_row_count INTEGER,
      error_message TEXT,
      metadata_json TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      submitted_at TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_manual_jobs_project
      ON manual_screening_jobs(project_id, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_manual_jobs_external
      ON manual_screening_jobs(project_id, external_job_id)
      WHERE external_job_id IS NOT NULL AND external_job_id <> '';

    CREATE TABLE IF NOT EXISTS manual_screening_candidates (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES manual_screening_jobs(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      row_index INTEGER NOT NULL,
      external_compound_id TEXT NOT NULL,
      name TEXT,
      library_name TEXT,
      smiles TEXT,
      score REAL,
      rank INTEGER,
      vina_docking_score REAL,
      raw_json TEXT,
      is_valid INTEGER NOT NULL DEFAULT 1,
      validation_message TEXT,
      selected INTEGER NOT NULL DEFAULT 0,
      selected_by TEXT REFERENCES users(id),
      selected_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_manual_candidates_job
      ON manual_screening_candidates(job_id, rank, row_index);
    CREATE INDEX IF NOT EXISTS idx_manual_candidates_project
      ON manual_screening_candidates(project_id, selected);

    CREATE TABLE IF NOT EXISTS pocket_prediction_jobs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      tool TEXT NOT NULL CHECK (tool IN ('fpocket', 'p2rank')),
      status TEXT NOT NULL CHECK (status IN ('prepared', 'validated', 'rejected')),
      notes TEXT,
      input_file_id TEXT REFERENCES files(id),
      output_file_id TEXT REFERENCES files(id),
      output_sha256 TEXT,
      pocket_count INTEGER,
      error_message TEXT,
      parsed_json TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_pocket_jobs_project
      ON pocket_prediction_jobs(project_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS pocket_predictions (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES pocket_prediction_jobs(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      rank INTEGER NOT NULL,
      label TEXT NOT NULL,
      score REAL,
      probability REAL,
      druggability REAL,
      volume REAL,
      center_x REAL,
      center_y REAL,
      center_z REAL,
      residues TEXT,
      raw_json TEXT,
      selected INTEGER NOT NULL DEFAULT 0,
      selected_by TEXT REFERENCES users(id),
      selected_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_pocket_predictions_job
      ON pocket_predictions(job_id, rank);

    CREATE TABLE IF NOT EXISTS gromacs_jobs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      candidate_id TEXT REFERENCES manual_screening_candidates(id),
      candidate_snapshot_json TEXT,
      job_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('prepared', 'validated', 'rejected')),
      template_version TEXT NOT NULL,
      notes TEXT,
      package_file_id TEXT REFERENCES files(id),
      package_sha256 TEXT,
      result_file_id TEXT REFERENCES files(id),
      result_sha256 TEXT,
      tool_version TEXT,
      summary_json TEXT,
      error_message TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_gromacs_jobs_project
      ON gromacs_jobs(project_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS admet_jobs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      job_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('prepared', 'validated', 'rejected')),
      notes TEXT,
      input_file_id TEXT REFERENCES files(id),
      result_file_id TEXT REFERENCES files(id),
      result_sha256 TEXT,
      row_count INTEGER,
      matched_count INTEGER,
      error_message TEXT,
      parsed_json TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_admet_jobs_project
      ON admet_jobs(project_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS admet_results (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES admet_jobs(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      candidate_id TEXT REFERENCES manual_screening_candidates(id),
      compound_key TEXT NOT NULL,
      smiles TEXT,
      matched INTEGER NOT NULL DEFAULT 0,
      endpoints_json TEXT,
      raw_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_admet_results_job
      ON admet_results(job_id, matched);

    CREATE TABLE IF NOT EXISTS hdock_jobs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      job_name TEXT NOT NULL,
      docking_mode TEXT NOT NULL CHECK (docking_mode IN ('protein-protein', 'protein-dna', 'protein-rna')),
      component_a_name TEXT NOT NULL,
      component_b_name TEXT NOT NULL,
      external_job_id TEXT,
      status TEXT NOT NULL CHECK (status IN ('prepared', 'submitted', 'validated', 'rejected')),
      notes TEXT,
      input_a_file_id TEXT REFERENCES files(id),
      input_b_file_id TEXT REFERENCES files(id),
      result_file_id TEXT REFERENCES files(id),
      result_sha256 TEXT,
      top_score REAL,
      model_count INTEGER,
      error_message TEXT,
      parsed_json TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_hdock_jobs_project
      ON hdock_jobs(project_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS haddock_jobs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      candidate_id TEXT REFERENCES manual_screening_candidates(id),
      candidate_snapshot_json TEXT,
      job_name TEXT NOT NULL,
      external_job_id TEXT,
      haddock_version TEXT,
      status TEXT NOT NULL CHECK (status IN ('prepared', 'submitted', 'validated', 'rejected')),
      notes TEXT,
      input_package_file_id TEXT REFERENCES files(id),
      result_file_id TEXT REFERENCES files(id),
      result_sha256 TEXT,
      model_count INTEGER,
      best_score REAL,
      error_message TEXT,
      summary_json TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_haddock_jobs_project
      ON haddock_jobs(project_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS haddock_models (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES haddock_jobs(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      model_name TEXT NOT NULL,
      rank INTEGER,
      score REAL,
      cluster TEXT,
      raw_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_haddock_models_job
      ON haddock_models(job_id, score);

    CREATE TABLE IF NOT EXISTS project_hits (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      candidate_id TEXT NOT NULL REFERENCES manual_screening_candidates(id),
      ranking INTEGER NOT NULL,
      drugclip_score REAL,
      haddock_best_score REAL NOT NULL,
      haddock_model_count INTEGER,
      haddock_cluster_count INTEGER,
      haddock_job_id TEXT REFERENCES haddock_jobs(id),
      rationale TEXT,
      confirmed_by TEXT NOT NULL REFERENCES users(id),
      confirmed_at TEXT NOT NULL,
      UNIQUE(project_id, candidate_id)
    );
    CREATE INDEX IF NOT EXISTS idx_project_hits_project
      ON project_hits(project_id, ranking);
  `);
  const projectColumns = db.prepare("PRAGMA table_info(projects)").all();
  if (!projectColumns.some((column) => column.name === "pocket_source")) {
    db.exec("ALTER TABLE projects ADD COLUMN pocket_source TEXT DEFAULT 'manual_record'");
  }
  return db;
}

function generateBootstrapPassword() {
  return `Shy-${crypto.randomBytes(10).toString("base64url")}-7!`;
}

function ensureBootstrapAdmin(db) {
  const count = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
  if (count > 0) return null;

  const username = String(process.env.SHAIYAN_ADMIN_USER || "admin").trim();
  const suppliedPassword = process.env.SHAIYAN_ADMIN_PASSWORD;
  const password = suppliedPassword || generateBootstrapPassword();
  const displayName = String(process.env.SHAIYAN_ADMIN_NAME || "课题组管理员").trim();
  const { hash, salt } = hashPassword(password);
  const now = nowIso();
  db.prepare(
    `INSERT INTO users
      (id, username, display_name, email, password_hash, password_salt, role, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'expert_admin', 1, ?)`,
  ).run(randomId("usr_"), username, displayName, "", hash, salt, now);

  if (!suppliedPassword) {
    const content = [
      "筛研内部版 · 初始管理员账号",
      `用户名: ${username}`,
      `密码: ${password}`,
      "角色: 专家/管理员 (expert_admin)",
      "",
      "首次登录后请在右上角用户菜单中修改密码。",
      "确认账号可用后，可删除本文件；数据库里只保存密码哈希。",
      "",
    ].join("\r\n");
    fs.writeFileSync(config.BOOTSTRAP_FILE, content, { encoding: "utf8", mode: 0o600 });
  }
  return { username, password, bootstrapFile: suppliedPassword ? null : config.BOOTSTRAP_FILE };
}

function ensurePublicGuest(db) {
  const username = "public_guest";
  const displayName = "公开访客";
  const existing = db.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").get(username);
  if (existing) {
    db.prepare(
      `UPDATE users
       SET display_name = ?, role = 'expert_admin', active = 1
       WHERE id = ?`,
    ).run(displayName, existing.id);
    return { username, displayName, publicMode: true };
  }
  const unusablePassword = crypto.randomBytes(32).toString("hex");
  const { hash, salt } = hashPassword(unusablePassword);
  db.prepare(
    `INSERT INTO users
      (id, username, display_name, email, password_hash, password_salt, role, active, created_at)
     VALUES (?, ?, ?, '', ?, ?, 'expert_admin', 1, ?)`,
  ).run(randomId("usr_"), username, displayName, hash, salt, nowIso());
  return { username, displayName, publicMode: true };
}

function initDatabase() {
  const db = openDatabase();
  const bootstrap = config.PUBLIC_ACCESS ? ensurePublicGuest(db) : ensureBootstrapAdmin(db);
  purgeExpiredSessions(db);
  return { db, bootstrap };
}

function transaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

module.exports = {
  openDatabase,
  initDatabase,
  transaction,
};
