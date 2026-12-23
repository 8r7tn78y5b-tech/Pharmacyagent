const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");

const config = require("./config");
const { initDatabase, transaction } = require("./database");
const {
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
  publicUser,
} = require("./security");
const {
  IntegrationError,
  getIntegrationStatuses,
  getIntegration,
  searchTargets,
  getUniProtRecord,
  normalizeUniProt,
  getStructureCandidates,
  fetchText,
} = require("./integrations");
const {
  ExportParseError,
  parseExportBuffer,
  normalizeScreeningRows,
} = require("./spreadsheet");
const { buildZip } = require("./archive");
const {
  PocketParseError,
  parsePocketOutput,
} = require("./pocket-parser");
const {
  GromacsParseError,
  parseGromacsArchive,
} = require("./gromacs-parser");
const {
  ModuleParseError,
  parseAdmetResult,
  parseHdockResult,
  parseHaddockResult,
} = require("./module-parsers");

class ApiError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const ROLE_LABELS = {
  researcher: "研究人员",
  expert_admin: "专家/管理员",
};

const FILE_CATEGORIES = {
  structure: "结构文件",
  pocket: "口袋依据",
  candidate: "候选资料",
  docking: "对接材料",
  drugclip_input: "DrugCLIP 输入材料",
  drugclip_export: "DrugCLIP 导出结果",
  pocket_input: "口袋预测输入",
  pocket_output: "口袋预测输出",
  gromacs_input: "GROMACS 输入包",
  gromacs_result: "GROMACS 结果归档",
  admet_input: "ADMETlab 输入 CSV",
  admet_result: "ADMETlab 结果文件",
  hdock_input: "HDOCK 组分文件",
  hdock_result: "HDOCK 结果归档",
  haddock_input: "HADDOCK 输入材料",
  haddock_result: "HADDOCK 结果归档",
  report: "报告附件",
  other: "其他文件",
};

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

const BLOCKED_STATIC_PREFIXES = ["/backend/", "/data/", "/.git/"];
const loginAttempts = new Map();

function setSecurityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
}

function sendJson(res, status, payload, headers = {}) {
  setSecurityHeaders(res);
  if (res.writableEnded) return;
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(body);
}

function sendError(res, error) {
  setSecurityHeaders(res);
  if (res.writableEnded) return;
  const status =
    error instanceof ApiError || error instanceof IntegrationError
      ? error.status || 500
      : 500;
  const code =
    error instanceof ApiError || error instanceof IntegrationError
      ? error.code
      : "INTERNAL_ERROR";
  const message =
    error instanceof ApiError || error instanceof IntegrationError
      ? error.message
      : "服务器处理请求时发生错误";
  if (status >= 500) console.error(error);
  sendJson(res, status, {
    error: {
      code,
      message,
      details: error.details || null,
      source: error.source || null,
    },
  });
}

async function readJsonBody(req, maxBytes = 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      throw new ApiError(413, "BODY_TOO_LARGE", "请求体超过允许大小");
    }
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  const text = Buffer.concat(chunks).toString("utf8");
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, "INVALID_JSON", "请求体不是有效的 JSON");
  }
}

function assertSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return;
  let originHost = "";
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ApiError(403, "INVALID_ORIGIN", "请求来源无效");
  }
  if (originHost !== req.headers.host) {
    throw new ApiError(403, "ORIGIN_MISMATCH", "不允许跨站修改请求");
  }
}

function requireUser(db, req) {
  if (config.PUBLIC_ACCESS) {
    const guest = db
      .prepare("SELECT * FROM users WHERE username = 'public_guest' COLLATE NOCASE AND active = 1")
      .get();
    if (!guest) {
      throw new ApiError(503, "PUBLIC_GUEST_MISSING", "公开访客尚未初始化，请重启服务");
    }
    return {
      tokenHash: null,
      user: publicUser(guest),
      expiresAt: null,
    };
  }
  const session = getSession(db, req);
  if (!session) {
    throw new ApiError(401, "AUTH_REQUIRED", "请先登录");
  }
  return session;
}

function requireAdmin(db, req) {
  if (config.PUBLIC_ACCESS) {
    throw new ApiError(403, "PUBLIC_MODE_DISABLED", "公开模式下不开放账号管理");
  }
  const session = requireUser(db, req);
  if (session.user.role !== "expert_admin") {
    throw new ApiError(403, "ADMIN_REQUIRED", "该操作需要专家/管理员角色");
  }
  return session;
}

function clientIp(req) {
  return String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "")
    .split(",")[0]
    .trim()
    .slice(0, 80);
}

function audit(db, req, user, action, projectId = null, details = null) {
  db.prepare(
    `INSERT INTO audit_logs (project_id, user_id, action, details_json, created_at, ip)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    projectId,
    user?.id || null,
    action,
    details ? JSON.stringify(details) : null,
    nowIso(),
    clientIp(req),
  );
}

function parseJson(value, fallback = null) {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function projectRow(db, id) {
  return db
    .prepare(
      `SELECT p.*,
              creator.display_name AS created_by_name,
              sc.display_name AS structure_confirmed_by_name,
              pc.display_name AS pocket_confirmed_by_name,
              (SELECT COUNT(*) FROM manual_screening_jobs j
               WHERE j.project_id = p.id AND j.status = 'validated') AS screening_validated_count,
              (SELECT COUNT(*) FROM manual_screening_candidates c
               WHERE c.project_id = p.id AND c.selected = 1 AND c.is_valid = 1) AS selected_candidate_count,
              (SELECT COUNT(*) FROM haddock_jobs hj
               WHERE hj.project_id = p.id AND hj.status = 'validated') AS haddock_validated_count,
              (SELECT COUNT(*) FROM project_hits ph WHERE ph.project_id = p.id) AS hit_count,
              (SELECT COUNT(*) FROM gromacs_jobs gj
               WHERE gj.project_id = p.id AND gj.status = 'validated') AS gromacs_validated_count,
              (SELECT COUNT(*) FROM admet_jobs aj
               WHERE aj.project_id = p.id AND aj.status = 'validated') AS admet_validated_count
       FROM projects p
       JOIN users creator ON creator.id = p.created_by
       LEFT JOIN users sc ON sc.id = p.structure_confirmed_by
       LEFT JOIN users pc ON pc.id = p.pocket_confirmed_by
       WHERE p.id = ?`,
    )
    .get(id);
}

function deriveStage(row) {
  if (!row.structure_id) return "structure";
  if (Number(row.screening_validated_count || 0) === 0) return "screening";
  if (Number(row.selected_candidate_count || 0) === 0) return "screening_review";
  if (Number(row.haddock_validated_count || 0) === 0) return "haddock";
  if (Number(row.hit_count || 0) === 0) return "hit_selection";
  if (Number(row.gromacs_validated_count || 0) < Number(row.hit_count || 0)) return "gromacs";
  if (Number(row.admet_validated_count || 0) < Number(row.hit_count || 0)) return "admet";
  return "complete";
}

function mapProject(row) {
  if (!row) return null;
  const targetSnapshot = parseJson(row.target_snapshot_json, {});
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    stage: deriveStage(row),
    target: {
      accession: row.target_accession,
      uniprotId: row.target_id || targetSnapshot.uniprotId || "",
      name: row.target_name,
      gene: row.gene_name || "",
      organism: row.organism,
      length: row.target_length || null,
      reviewed: Boolean(targetSnapshot.reviewed),
      pdbCount: targetSnapshot.pdbCount ?? null,
      functionSummary: targetSnapshot.functionSummary || "",
      sourceUrl:
        targetSnapshot.sourceUrl ||
        `https://www.uniprot.org/uniprotkb/${row.target_accession}/entry`,
    },
    createdBy: {
      id: row.created_by,
      displayName: row.created_by_name,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    structure: {
      id: row.structure_id || null,
      confirmedBy: row.structure_confirmed_by
        ? {
            id: row.structure_confirmed_by,
            displayName: row.structure_confirmed_by_name,
          }
        : null,
      confirmedAt: row.structure_confirmed_at || null,
    },
    pocket: {
      label: row.pocket_label || "",
      residues: row.pocket_residues || "",
      note: row.pocket_note || "",
      confirmedBy: row.pocket_confirmed_by
        ? {
            id: row.pocket_confirmed_by,
            displayName: row.pocket_confirmed_by_name,
          }
        : null,
      confirmedAt: row.pocket_confirmed_at || null,
      source: row.pocket_confirmed_at ? row.pocket_source || "manual_record" : null,
    },
    screening: {
      validatedJobs: Number(row.screening_validated_count || 0),
      selectedCandidates: Number(row.selected_candidate_count || 0),
      mode: "manual_bridge",
      platform: "DrugCLIP",
      library: "Drug The Whole Genome",
    },
    workflow: {
      haddockValidated: Number(row.haddock_validated_count || 0),
      hits: Number(row.hit_count || 0),
      gromacsValidated: Number(row.gromacs_validated_count || 0),
      admetValidated: Number(row.admet_validated_count || 0),
    },
  };
}

function mapStructure(row, confirmedId = null) {
  return {
    id: row.structure_id,
    source: row.source,
    method: row.method || "",
    resolution: row.resolution || "",
    grade: row.grade,
    gradeLabel: row.grade_label,
    title: row.title || "",
    chains: row.chains || "",
    coverage: row.coverage || "",
    ligands: row.ligands || "",
    url: row.url || "",
    note: row.note || "",
    metadata: parseJson(row.metadata_json, {}),
    fetchedAt: row.fetched_at,
    confirmed: confirmedId === row.structure_id,
  };
}

function listStructures(db, project, refresh = false) {
  const rows = db
    .prepare("SELECT * FROM structures WHERE project_id = ? ORDER BY position ASC, structure_id ASC")
    .all(project.id);
  if (project.structure_id) {
    return {
      rows,
      structures: rows.map((row) => mapStructure(row, project.structure_id)),
    };
  }
  return { rows, structures: rows.map((row) => mapStructure(row, null)) };
}

async function syncStructures(db, req, user, project, { force = false, auditFetch = false } = {}) {
  const existing = db
    .prepare(
      "SELECT COUNT(*) AS count, MAX(fetched_at) AS fetched_at FROM structures WHERE project_id = ?",
    )
    .get(project.id);
  const lastFetched = existing.fetched_at ? new Date(existing.fetched_at).getTime() : 0;
  const stale = !existing.count || Date.now() - lastFetched > 12 * 60 * 60 * 1000;
  if (!force && !stale) return existingSnapshot(db, project);

  const result = await getStructureCandidates({
    target_accession: project.target_accession,
    target_name: project.target_name,
    gene_name: project.gene_name,
    target_length: project.target_length,
  });

  transaction(db, () => {
    const statement = db.prepare(
      `INSERT INTO structures
        (project_id, structure_id, position, source, method, resolution, grade, grade_label,
         title, chains, coverage, ligands, url, note, metadata_json, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(project_id, structure_id) DO UPDATE SET
         position = excluded.position,
         source = excluded.source,
         method = excluded.method,
         resolution = excluded.resolution,
         grade = excluded.grade,
         grade_label = excluded.grade_label,
         title = excluded.title,
         chains = excluded.chains,
         coverage = excluded.coverage,
         ligands = excluded.ligands,
         url = excluded.url,
         note = excluded.note,
         metadata_json = excluded.metadata_json,
         fetched_at = excluded.fetched_at`,
    );
    result.candidates.forEach((candidate, index) => {
      statement.run(
        project.id,
        candidate.id,
        index,
        candidate.source,
        candidate.method,
        candidate.resolution,
        candidate.grade,
        candidate.gradeLabel,
        candidate.title,
        candidate.chains,
        candidate.coverage,
        candidate.ligands,
        candidate.url,
        candidate.note,
        JSON.stringify(candidate.metadata || {}),
        result.fetchedAt,
      );
    });
    if (auditFetch) {
      audit(db, req, user, "structures.refresh", project.id, {
        fetchedAt: result.fetchedAt,
        candidateCount: result.candidates.length,
      });
    } else if (!existing.count) {
      audit(db, req, user, "structures.fetch", project.id, {
        fetchedAt: result.fetchedAt,
        candidateCount: result.candidates.length,
      });
    }
  });
  const snapshot = existingSnapshot(db, project);
  snapshot.fetchedAt = result.fetchedAt;
  snapshot.source.pdbReferenceCount = result.pdbReferenceCount;
  snapshot.source.warnings = result.warnings;
  return snapshot;
}

function existingSnapshot(db, project) {
  const { rows, structures } = listStructures(db, project);
  const latest = rows.reduce((value, row) => {
    if (!value || row.fetched_at > value) return row.fetched_at;
    return value;
  }, null);
  const metadata = rows[0] ? parseJson(rows[0].metadata_json, {}) : {};
  return {
    fetchedAt: latest,
    structures,
    source: {
      pdbReferenceCount: null,
      shownExperimentalCount: structures.filter((item) => item.source === "RCSB PDB").length,
      warnings: structures.length ? [] : ["尚未从公开数据源同步结构候选。"],
      sampleMetadata: metadata,
    },
  };
}

function listFiles(db, projectId) {
  return db
    .prepare(
      `SELECT f.*, u.display_name AS uploaded_by_name
       FROM files f JOIN users u ON u.id = f.uploaded_by
       WHERE f.project_id = ?
       ORDER BY f.created_at DESC`,
    )
    .all(projectId)
    .map(mapFile);
}

function getFileRow(db, id) {
  return db
    .prepare(
      `SELECT f.*, u.display_name AS uploaded_by_name
       FROM files f JOIN users u ON u.id = f.uploaded_by
       WHERE f.id = ?`,
    )
    .get(id);
}

function mapFile(row) {
  return {
    id: row.id,
    projectId: row.project_id,
    category: row.category,
    categoryLabel: FILE_CATEGORIES[row.category] || row.category,
    originalName: row.original_name,
    mimeType: row.mime_type || "application/octet-stream",
    size: row.size,
    sha256: row.sha256,
    uploadedBy: {
      id: row.uploaded_by,
      displayName: row.uploaded_by_name,
    },
    createdAt: row.created_at,
    downloadUrl: `/api/files/${row.id}/download`,
  };
}

function mapManualJob(row) {
  if (!row) return null;
  return {
    id: row.id,
    projectId: row.project_id,
    platform: row.platform,
    externalJobId: row.external_job_id || "",
    jobName: row.job_name,
    moleculeLibrary: row.molecule_library,
    screeningModel: row.screening_model,
    topK: row.top_k ?? null,
    status: row.status,
    notes: row.notes || "",
    materialManifestFileId: row.material_manifest_file_id || null,
    exportFileId: row.export_file_id || null,
    exportFileName: row.export_file_name || "",
    exportSha256: row.export_sha256 || "",
    rowCount: row.row_count ?? null,
    validRowCount: row.valid_row_count ?? null,
    candidateCount: Number(row.candidate_count || 0),
    selectedCount: Number(row.selected_count || 0),
    validation: parseJson(row.metadata_json, null),
    errorMessage: row.error_message || "",
    createdBy: {
      id: row.created_by,
      displayName: row.created_by_name,
    },
    createdAt: row.created_at,
    submittedAt: row.submitted_at || null,
    updatedAt: row.updated_at,
  };
}

const MANUAL_JOB_SELECT = `
  SELECT j.*, u.display_name AS created_by_name, f.original_name AS export_file_name,
         (SELECT COUNT(*) FROM manual_screening_candidates c WHERE c.job_id = j.id) AS candidate_count,
         (SELECT COUNT(*) FROM manual_screening_candidates c
          WHERE c.job_id = j.id AND c.selected = 1) AS selected_count
  FROM manual_screening_jobs j
  JOIN users u ON u.id = j.created_by
  LEFT JOIN files f ON f.id = j.export_file_id
`;

function listManualJobs(db, projectId) {
  return db
    .prepare(`${MANUAL_JOB_SELECT} WHERE j.project_id = ? ORDER BY j.created_at DESC`)
    .all(projectId)
    .map(mapManualJob);
}

function manualJobRow(db, projectId, jobId) {
  return db
    .prepare(`${MANUAL_JOB_SELECT} WHERE j.project_id = ? AND j.id = ?`)
    .get(projectId, jobId);
}

function mapManualCandidate(row) {
  return {
    id: row.id,
    jobId: row.job_id,
    projectId: row.project_id,
    rowIndex: row.row_index,
    externalCompoundId: row.external_compound_id,
    name: row.name || "",
    libraryName: row.library_name || "",
    smiles: row.smiles || "",
    score: row.score,
    rank: row.rank,
    vinaDockingScore: row.vina_docking_score,
    isValid: Boolean(row.is_valid),
    validationMessage: row.validation_message || "",
    selected: Boolean(row.selected),
    selectedBy: row.selected_by
      ? { id: row.selected_by, displayName: row.selected_by_name || "" }
      : null,
    selectedAt: row.selected_at || null,
    createdAt: row.created_at,
  };
}

function listManualCandidates(db, projectId, jobId, limit = 500) {
  const rows = db
    .prepare(
      `SELECT c.*, u.display_name AS selected_by_name
       FROM manual_screening_candidates c
       LEFT JOIN users u ON u.id = c.selected_by
       WHERE c.project_id = ? AND c.job_id = ?
       ORDER BY c.rank ASC, c.row_index ASC
       LIMIT ?`,
    )
    .all(projectId, jobId, limit);
  return rows.map(mapManualCandidate);
}

function listAllManualCandidates(db, projectId, limit = 1000) {
  return db
    .prepare(
      `SELECT c.*, u.display_name AS selected_by_name, j.external_job_id, j.job_name
       FROM manual_screening_candidates c
       JOIN manual_screening_jobs j ON j.id = c.job_id
       LEFT JOIN users u ON u.id = c.selected_by
       WHERE c.project_id = ?
       ORDER BY c.selected DESC, c.rank ASC, c.row_index ASC
       LIMIT ?`,
    )
    .all(projectId, limit)
    .map((row) => ({
      ...mapManualCandidate(row),
      externalJobId: row.external_job_id || "",
      jobName: row.job_name || "",
    }));
}

const POCKET_JOB_SELECT = `
  SELECT j.*, u.display_name AS created_by_name, f.original_name AS output_file_name,
         (SELECT COUNT(*) FROM pocket_predictions p WHERE p.job_id = j.id) AS prediction_count
  FROM pocket_prediction_jobs j
  JOIN users u ON u.id = j.created_by
  LEFT JOIN files f ON f.id = j.output_file_id
`;

function mapPocketJob(row) {
  if (!row) return null;
  return {
    id: row.id,
    projectId: row.project_id,
    tool: row.tool,
    status: row.status,
    notes: row.notes || "",
    inputFileId: row.input_file_id || null,
    outputFileId: row.output_file_id || null,
    outputFileName: row.output_file_name || "",
    outputSha256: row.output_sha256 || "",
    pocketCount: row.pocket_count ?? null,
    predictionCount: Number(row.prediction_count || 0),
    errorMessage: row.error_message || "",
    parsed: parseJson(row.parsed_json, null),
    createdBy: { id: row.created_by, displayName: row.created_by_name },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function listPocketJobs(db, projectId) {
  return db
    .prepare(`${POCKET_JOB_SELECT} WHERE j.project_id = ? ORDER BY j.created_at DESC`)
    .all(projectId)
    .map(mapPocketJob);
}

function pocketJobRow(db, projectId, jobId) {
  return db
    .prepare(`${POCKET_JOB_SELECT} WHERE j.project_id = ? AND j.id = ?`)
    .get(projectId, jobId);
}

function mapPocketPrediction(row) {
  return {
    id: row.id,
    jobId: row.job_id,
    projectId: row.project_id,
    rank: row.rank,
    label: row.label,
    score: row.score,
    probability: row.probability,
    druggability: row.druggability,
    volume: row.volume,
    center: { x: row.center_x, y: row.center_y, z: row.center_z },
    residues: splitTextList(row.residues),
    selected: Boolean(row.selected),
    createdAt: row.created_at,
  };
}

function splitTextList(value) {
  const text = String(value || "").trim();
  if (!text) return [];
  return [...new Set(text.split(/[;,\s]+/).map((item) => item.trim()).filter(Boolean))];
}

function listPocketPredictions(db, jobId) {
  return db
    .prepare("SELECT * FROM pocket_predictions WHERE job_id = ? ORDER BY rank ASC")
    .all(jobId)
    .map(mapPocketPrediction);
}

const GROMACS_JOB_SELECT = `
  SELECT j.*, u.display_name AS created_by_name,
         pf.original_name AS package_file_name,
         rf.original_name AS result_file_name
  FROM gromacs_jobs j
  JOIN users u ON u.id = j.created_by
  LEFT JOIN files pf ON pf.id = j.package_file_id
  LEFT JOIN files rf ON rf.id = j.result_file_id
`;

function mapGromacsJob(row) {
  if (!row) return null;
  return {
    id: row.id,
    projectId: row.project_id,
    candidateId: row.candidate_id || null,
    candidate: parseJson(row.candidate_snapshot_json, null),
    jobName: row.job_name,
    status: row.status,
    templateVersion: row.template_version,
    notes: row.notes || "",
    packageFileId: row.package_file_id || null,
    packageFileName: row.package_file_name || "",
    packageSha256: row.package_sha256 || "",
    resultFileId: row.result_file_id || null,
    resultFileName: row.result_file_name || "",
    resultSha256: row.result_sha256 || "",
    toolVersion: row.tool_version || "",
    summary: parseJson(row.summary_json, null),
    errorMessage: row.error_message || "",
    createdBy: { id: row.created_by, displayName: row.created_by_name },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function listGromacsJobs(db, projectId) {
  return db
    .prepare(`${GROMACS_JOB_SELECT} WHERE j.project_id = ? ORDER BY j.created_at DESC`)
    .all(projectId)
    .map(mapGromacsJob);
}

function gromacsJobRow(db, projectId, jobId) {
  return db
    .prepare(`${GROMACS_JOB_SELECT} WHERE j.project_id = ? AND j.id = ?`)
    .get(projectId, jobId);
}

const ADMET_JOB_SELECT = `
  SELECT j.*, u.display_name AS created_by_name,
         inf.original_name AS input_file_name,
         rf.original_name AS result_file_name
  FROM admet_jobs j
  JOIN users u ON u.id = j.created_by
  LEFT JOIN files inf ON inf.id = j.input_file_id
  LEFT JOIN files rf ON rf.id = j.result_file_id
`;

function mapAdmetJob(row) {
  if (!row) return null;
  return {
    id: row.id,
    projectId: row.project_id,
    jobName: row.job_name,
    status: row.status,
    notes: row.notes || "",
    inputFileId: row.input_file_id || null,
    inputFileName: row.input_file_name || "",
    resultFileId: row.result_file_id || null,
    resultFileName: row.result_file_name || "",
    resultSha256: row.result_sha256 || "",
    rowCount: row.row_count ?? null,
    matchedCount: row.matched_count ?? null,
    errorMessage: row.error_message || "",
    parsed: parseJson(row.parsed_json, null),
    createdBy: { id: row.created_by, displayName: row.created_by_name },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function listAdmetJobs(db, projectId) {
  return db
    .prepare(`${ADMET_JOB_SELECT} WHERE j.project_id = ? ORDER BY j.created_at DESC`)
    .all(projectId)
    .map(mapAdmetJob);
}

function admetJobRow(db, projectId, jobId) {
  return db
    .prepare(`${ADMET_JOB_SELECT} WHERE j.project_id = ? AND j.id = ?`)
    .get(projectId, jobId);
}

function listAdmetResults(db, jobId) {
  return db
    .prepare(
      `SELECT r.*, c.external_compound_id AS candidate_external_id
       FROM admet_results r
       LEFT JOIN manual_screening_candidates c ON c.id = r.candidate_id
       WHERE r.job_id = ?
       ORDER BY r.rowid ASC`,
    )
    .all(jobId)
    .map((row) => ({
      id: row.id,
      jobId: row.job_id,
      candidateId: row.candidate_id || null,
      candidateExternalId: row.candidate_external_id || null,
      compoundKey: row.compound_key,
      smiles: row.smiles || "",
      matched: Boolean(row.matched),
      endpoints: parseJson(row.endpoints_json, {}),
      raw: parseJson(row.raw_json, {}),
    }));
}

const HDOCK_JOB_SELECT = `
  SELECT j.*, u.display_name AS created_by_name,
         af.original_name AS input_a_file_name,
         bf.original_name AS input_b_file_name,
         rf.original_name AS result_file_name
  FROM hdock_jobs j
  JOIN users u ON u.id = j.created_by
  LEFT JOIN files af ON af.id = j.input_a_file_id
  LEFT JOIN files bf ON bf.id = j.input_b_file_id
  LEFT JOIN files rf ON rf.id = j.result_file_id
`;

function mapHdockJob(row) {
  if (!row) return null;
  return {
    id: row.id,
    projectId: row.project_id,
    jobName: row.job_name,
    dockingMode: row.docking_mode,
    componentAName: row.component_a_name,
    componentBName: row.component_b_name,
    externalJobId: row.external_job_id || "",
    status: row.status,
    notes: row.notes || "",
    inputAFileId: row.input_a_file_id || null,
    inputAFileName: row.input_a_file_name || "",
    inputBFileId: row.input_b_file_id || null,
    inputBFileName: row.input_b_file_name || "",
    resultFileId: row.result_file_id || null,
    resultFileName: row.result_file_name || "",
    resultSha256: row.result_sha256 || "",
    topScore: row.top_score,
    modelCount: row.model_count,
    errorMessage: row.error_message || "",
    parsed: parseJson(row.parsed_json, null),
    createdBy: { id: row.created_by, displayName: row.created_by_name },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function listHdockJobs(db, projectId) {
  return db
    .prepare(`${HDOCK_JOB_SELECT} WHERE j.project_id = ? ORDER BY j.created_at DESC`)
    .all(projectId)
    .map(mapHdockJob);
}

function hdockJobRow(db, projectId, jobId) {
  return db
    .prepare(`${HDOCK_JOB_SELECT} WHERE j.project_id = ? AND j.id = ?`)
    .get(projectId, jobId);
}

const HADDOCK_JOB_SELECT = `
  SELECT j.*, u.display_name AS created_by_name,
         inf.original_name AS input_file_name,
         rf.original_name AS result_file_name
  FROM haddock_jobs j
  JOIN users u ON u.id = j.created_by
  LEFT JOIN files inf ON inf.id = j.input_package_file_id
  LEFT JOIN files rf ON rf.id = j.result_file_id
`;

function mapHaddockJob(row) {
  if (!row) return null;
  return {
    id: row.id,
    projectId: row.project_id,
    candidateId: row.candidate_id || null,
    candidate: parseJson(row.candidate_snapshot_json, null),
    jobName: row.job_name,
    externalJobId: row.external_job_id || "",
    haddockVersion: row.haddock_version || "",
    status: row.status,
    notes: row.notes || "",
    inputPackageFileId: row.input_package_file_id || null,
    inputFileName: row.input_file_name || "",
    resultFileId: row.result_file_id || null,
    resultFileName: row.result_file_name || "",
    resultSha256: row.result_sha256 || "",
    modelCount: row.model_count ?? null,
    bestScore: row.best_score,
    errorMessage: row.error_message || "",
    summary: parseJson(row.summary_json, null),
    createdBy: { id: row.created_by, displayName: row.created_by_name },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function listHaddockJobs(db, projectId) {
  return db
    .prepare(`${HADDOCK_JOB_SELECT} WHERE j.project_id = ? ORDER BY j.created_at DESC`)
    .all(projectId)
    .map(mapHaddockJob);
}

function haddockJobRow(db, projectId, jobId) {
  return db
    .prepare(`${HADDOCK_JOB_SELECT} WHERE j.project_id = ? AND j.id = ?`)
    .get(projectId, jobId);
}

function listHaddockModels(db, jobId) {
  return db
    .prepare("SELECT * FROM haddock_models WHERE job_id = ? ORDER BY score ASC, id ASC")
    .all(jobId)
    .map((row) => ({
      id: row.id,
      jobId: row.job_id,
      modelName: row.model_name,
      rank: row.rank,
      score: row.score,
      cluster: row.cluster || "",
      raw: parseJson(row.raw_json, {}),
    }));
}

function listProjectHits(db, projectId) {
  return db
    .prepare(
      `SELECT h.*, c.external_compound_id, c.name AS candidate_name, c.library_name,
              c.smiles, c.score AS drugclip_score, c.rank AS drugclip_rank,
              u.display_name AS confirmed_by_name
       FROM project_hits h
       JOIN manual_screening_candidates c ON c.id = h.candidate_id
       JOIN users u ON u.id = h.confirmed_by
       WHERE h.project_id = ?
       ORDER BY h.ranking ASC`,
    )
    .all(projectId)
    .map((row) => ({
      id: row.id,
      projectId: row.project_id,
      candidateId: row.candidate_id,
      ranking: row.ranking,
      drugclipScore: row.drugclip_score,
      haddockBestScore: row.haddock_best_score,
      haddockModelCount: row.haddock_model_count,
      haddockClusterCount: row.haddock_cluster_count,
      haddockJobId: row.haddock_job_id,
      rationale: row.rationale || "",
      confirmedBy: { id: row.confirmed_by, displayName: row.confirmed_by_name },
      confirmedAt: row.confirmed_at,
      candidate: {
        id: row.candidate_id,
        externalCompoundId: row.external_compound_id,
        name: row.candidate_name || "",
        libraryName: row.library_name || "",
        smiles: row.smiles || "",
        score: row.drugclip_score,
        rank: row.drugclip_rank,
      },
    }));
}

function listHaddockRanking(db, projectId) {
  const candidates = db
    .prepare(
      `SELECT * FROM manual_screening_candidates
       WHERE project_id = ? AND selected = 1 AND is_valid = 1
       ORDER BY rank ASC`,
    )
    .all(projectId);
  const validatedJobs = listHaddockJobs(db, projectId).filter(
    (job) => job.status === "validated",
  );
  const hitIds = new Set(
    db
      .prepare("SELECT candidate_id FROM project_hits WHERE project_id = ?")
      .all(projectId)
      .map((row) => row.candidate_id),
  );
  return candidates
    .map((candidate) => {
      const jobs = validatedJobs
        .filter((job) => job.candidateId === candidate.id)
        .sort((a, b) => Number(a.bestScore) - Number(b.bestScore));
      const bestJob = jobs[0] || null;
      return {
        candidate: {
          id: candidate.id,
          externalCompoundId: candidate.external_compound_id,
          name: candidate.name || "",
          libraryName: candidate.library_name || "",
          smiles: candidate.smiles || "",
          score: candidate.score,
          rank: candidate.rank,
        },
        haddock: bestJob
          ? {
              validated: true,
              jobId: bestJob.id,
              externalJobId: bestJob.externalJobId,
              haddockVersion: bestJob.haddockVersion,
              bestScore: bestJob.bestScore,
              modelCount: bestJob.modelCount,
              clusterCount: bestJob.summary?.clusterCount ?? null,
            }
          : { validated: false },
        isConfirmedHit: hitIds.has(candidate.id),
      };
    })
    .sort((a, b) => {
      if (a.haddock.validated !== b.haddock.validated) return a.haddock.validated ? -1 : 1;
      if (a.haddock.validated) {
        const diff = Number(a.haddock.bestScore) - Number(b.haddock.bestScore);
        if (diff !== 0) return diff;
      }
      return Number(b.candidate.score || 0) - Number(a.candidate.score || 0);
    });
}

function storeGeneratedFile(
  db,
  { projectId, category, originalName, buffer, mimeType, userId },
) {
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const rawExt = path.extname(originalName).toLowerCase();
  const ext = /^\.[a-z0-9]{1,10}$/.test(rawExt) ? rawExt : "";
  const existing = db
    .prepare("SELECT * FROM files WHERE project_id = ? AND category = ? AND original_name = ?")
    .get(projectId, category, originalName);
  const id = existing?.id || randomId("file_");
  const storedName = existing?.stored_name || `${id}${ext}`;
  const storedPath = path.join(config.UPLOAD_DIR, path.basename(storedName));
  fs.writeFileSync(storedPath, buffer);
  const now = nowIso();
  if (existing) {
    db.prepare(
      `UPDATE files SET stored_name = ?, mime_type = ?, size = ?, sha256 = ?,
                        uploaded_by = ?, created_at = ?
       WHERE id = ?`,
    ).run(
      storedName,
      mimeType || "application/octet-stream",
      buffer.length,
      sha256,
      userId,
      now,
      id,
    );
  } else {
    db.prepare(
      `INSERT INTO files
        (id, project_id, category, original_name, stored_name, mime_type, size, sha256, uploaded_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      projectId,
      category,
      originalName,
      storedName,
      mimeType || "application/octet-stream",
      buffer.length,
      sha256,
      userId,
      now,
    );
  }
  db.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").run(now, projectId);
  return mapFile(getFileRow(db, id));
}

async function streamRequestToDisk(req, originalName) {
  const declaredLength = Number(req.headers["content-length"] || 0);
  if (declaredLength > config.MAX_UPLOAD_BYTES) {
    throw new ApiError(413, "FILE_TOO_LARGE", "单个文件不能超过 50 MB");
  }
  const id = randomId("file_");
  const rawExt = path.extname(originalName).toLowerCase();
  const ext = /^\.[a-z0-9]{1,10}$/.test(rawExt) ? rawExt : "";
  const storedName = `${id}${ext}`;
  const finalPath = path.join(config.UPLOAD_DIR, storedName);
  const tempPath = `${finalPath}.part`;
  const hash = crypto.createHash("sha256");
  let size = 0;
  const limiter = new Transform({
    transform(chunk, encoding, callback) {
      size += chunk.length;
      if (size > config.MAX_UPLOAD_BYTES) {
        callback(new ApiError(413, "FILE_TOO_LARGE", "单个文件不能超过 50 MB"));
        return;
      }
      hash.update(chunk);
      callback(null, chunk);
    },
  });
  try {
    await pipeline(req, limiter, fs.createWriteStream(tempPath, { flags: "wx" }));
    if (size === 0) throw new ApiError(400, "EMPTY_FILE", "不能上传空文件");
    fs.renameSync(tempPath, finalPath);
    return {
      id,
      storedName,
      finalPath,
      size,
      sha256: hash.digest("hex"),
    };
  } catch (error) {
    for (const filePath of [tempPath, finalPath]) {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        // Best-effort cleanup.
      }
    }
    throw error;
  }
}

function registerStreamedFile(
  db,
  { stored, projectId, category, originalName, mimeType, userId },
) {
  const createdAt = nowIso();
  db.prepare(
    `INSERT INTO files
      (id, project_id, category, original_name, stored_name, mime_type, size, sha256, uploaded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    stored.id,
    projectId,
    category,
    originalName,
    stored.storedName,
    mimeType || "application/octet-stream",
    stored.size,
    stored.sha256,
    userId,
    createdAt,
  );
  db.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").run(createdAt, projectId);
  return mapFile(getFileRow(db, stored.id));
}

function listAudit(db, projectId = null, limit = 100) {
  const rows = projectId
    ? db
        .prepare(
          `SELECT a.*, u.display_name AS user_name
           FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
           WHERE a.project_id = ?
           ORDER BY a.id DESC LIMIT ?`,
        )
        .all(projectId, limit)
    : db
        .prepare(
          `SELECT a.*, u.display_name AS user_name
           FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
           ORDER BY a.id DESC LIMIT ?`,
        )
        .all(limit);
  return rows.map((row) => ({
    id: row.id,
    projectId: row.project_id,
    user: row.user_id ? { id: row.user_id, displayName: row.user_name || "未知用户" } : null,
    action: row.action,
    details: parseJson(row.details_json, null),
    createdAt: row.created_at,
    ip: row.ip || "",
  }));
}

function generateProjectCode(db) {
  const date = new Date().toISOString().slice(2, 10).replaceAll("-", "");
  const count = db.prepare("SELECT COUNT(*) AS count FROM projects").get().count;
  let number = count + 1;
  let code = "";
  while (true) {
    code = `PRJ-${date}-${String(number).padStart(3, "0")}`;
    const exists = db.prepare("SELECT 1 AS found FROM projects WHERE code = ?").get(code);
    if (!exists) return code;
    number += 1;
  }
}

function integrationBoundary(key) {
  const integration = getIntegration(key);
  return new ApiError(
    423,
    "INTEGRATION_NOT_CONFIGURED",
    `${integration?.name || key} 尚未接入。${integration?.description || "等待课题组确认资源与接口条件。"}`,
    {
      integration,
      realState: "not_configured",
      note: "后端不会为该模块生成演示候选、预测值或计算结果。",
    },
  );
}

async function downloadProjectStructureFile(project, structureRow) {
  const metadata = parseJson(structureRow.metadata_json, {});
  const candidates = metadata.pdbUrl
    ? [metadata.pdbUrl]
    : [
        `https://files.rcsb.org/download/${project.structure_id}.pdb`,
        `https://files.rcsb.org/download/${project.structure_id}.cif`,
      ];
  let lastError = null;
  for (const candidateUrl of candidates) {
    try {
      const text = await fetchText(candidateUrl, {
        source: `结构文件 ${project.structure_id} `,
        timeout: 30000,
      });
      if (text && text.trim().length >= 50) {
        return {
          buffer: Buffer.from(text, "utf8"),
          ext: candidateUrl.toLowerCase().endsWith(".cif") ? ".cif" : ".pdb",
          downloadedFrom: candidateUrl,
        };
      }
    } catch (error) {
      lastError = error;
    }
  }
  throw new ApiError(
    502,
    "STRUCTURE_FILE_UNAVAILABLE",
    `无法下载已确认结构文件：${lastError?.message || "内容为空"}`,
  );
}

const GROMACS_TEMPLATE_VERSION = "development-validation-draft-v1";

function gromacsMdpFiles() {
  const common = `cutoff-scheme = Verlet
coulombtype = PME
rcoulomb = 1.0
rvdw = 1.0
rlist = 1.0
pbc = xyz
constraints = h-bonds
constraint-algorithm = lincs
`;
  return {
    "mdp/em.mdp": `; Shaiyan GROMACS validation draft - NOT a final research protocol
integrator = steep
nsteps = 5000
emtol = 1000.0
emstep = 0.01
${common}`,
    "mdp/nvt.mdp": `; Shaiyan GROMACS validation draft - expert review required
define = -DFLEXIBLE
integrator = md
dt = 0.002
nsteps = 50000
continuation = no
gen-vel = yes
gen-temp = 300
gen-seed = -1
tcoupl = V-rescale
tc-grps = System
tau-t = 0.5
ref-t = 300
pcoupl = no
nstxout-compressed = 5000
nstenergy = 5000
nstlog = 5000
${common}`,
    "mdp/npt.mdp": `; Shaiyan GROMACS validation draft - expert review required
integrator = md
dt = 0.002
nsteps = 50000
continuation = yes
gen-vel = no
tcoupl = V-rescale
tc-grps = System
tau-t = 0.5
ref-t = 300
pcoupl = C-rescale
pcoupltype = isotropic
tau-p = 5.0
ref-p = 1.0
compressibility = 4.5e-5
nstxout-compressed = 5000
nstenergy = 5000
nstlog = 5000
${common}`,
    "mdp/md.mdp": `; Shaiyan GROMACS validation draft - 1 ns smoke run only
; The expert must replace duration, force field, restraints and repeats before research use.
integrator = md
dt = 0.002
nsteps = 500000
continuation = yes
gen-vel = no
tcoupl = V-rescale
tc-grps = System
tau-t = 0.5
ref-t = 300
pcoupl = C-rescale
pcoupltype = isotropic
tau-p = 5.0
ref-p = 1.0
compressibility = 4.5e-5
nstxout-compressed = 5000
nstenergy = 5000
nstlog = 5000
${common}`,
  };
}

function textScript(lines) {
  return `${lines.join("\n")}\n`.replaceAll("\r\n", "\n");
}

function buildGromacsPackage({
  project,
  structure,
  structureDownload,
  candidate,
  jobName,
  notes,
}) {
  const candidateSnapshot = {
    id: candidate.id,
    externalCompoundId: candidate.external_compound_id,
    name: candidate.name || "",
    libraryName: candidate.library_name || "",
    smiles: candidate.smiles,
    drugclipScore: candidate.score,
    vinaDockingScore: candidate.vina_docking_score,
  };
  const candidateCsv = [
    "candidate_id,external_compound_id,name,library_name,smiles,drugclip_score,vina_docking_score",
    [
      candidate.id,
      candidate.external_compound_id,
      candidate.name || "",
      candidate.library_name || "",
      candidate.smiles,
      candidate.score ?? "",
      candidate.vina_docking_score ?? "",
    ]
      .map((value) => `"${String(value).replaceAll('"', '""')}"`)
      .join(","),
  ].join("\n");
  const manifest = {
    schema: "shaiyan.gromacs.semi-auto-package.v1",
    generatedAt: nowIso(),
    mode: "manual_bridge",
    templateVersion: GROMACS_TEMPLATE_VERSION,
    project: { id: project.id, code: project.code, name: project.name },
    target: {
      accession: project.target_accession,
      name: project.target_name,
      gene: project.gene_name || "",
    },
    structure: {
      id: project.structure_id,
      source: structure.source,
      method: structure.method,
      resolution: structure.resolution,
      downloadedFrom: structureDownload.downloadedFrom,
    },
    pocket: {
      label: project.pocket_label || "未指定（可选）",
      residues: project.pocket_residues || "未指定（可选）",
      note: project.pocket_note || "",
      source: project.pocket_source || "manual_record",
    },
    candidate: candidateSnapshot,
    job: { name: jobName, notes: notes || "" },
    disclaimer:
      "development-validation-draft-v1 仅用于 Linux 验证流程。力场、配体拓扑、溶剂、离子、限制、模拟时长和重复次数必须由课题组专家确认后才能用于正式研究。",
  };
  const entries = {
    "manifest.json": JSON.stringify(manifest, null, 2),
    [`protein/protein${structureDownload.ext}`]: structureDownload.buffer,
    "candidate.csv": `\uFEFF${candidateCsv}\n`,
    "README_LINUX.md": textScript([
      "# 筛研 · GROMACS 半自动验证包",
      "",
      `模板版本：${GROMACS_TEMPLATE_VERSION}`,
      "",
      "> 这是用于验证网站与 Linux/GROMACS 数据链的开发草案，不是最终科研协议。正式使用前必须由课题组专家确认力场、配体拓扑、溶剂、离子、限制、时长和重复次数。",
      "",
      "## 0. 检查环境",
      "",
      "```bash",
      "bash check_gromacs.sh",
      "```",
      "",
      "## 1. 准备蛋白-配体体系",
      "",
      "- `protein/`：已确认的蛋白结构。",
      "- `candidate.csv`：从 DrugCLIP 回传并选入的候选 SMILES。",
      "- 请使用课题组已验证的配体参数/拓扑流程，生成：",
      "  - `prepared/system.gro`",
      "  - `prepared/topol.top`",
      "- 若使用其他力场，请同步修改 `mdp/` 中的设置。",
      "",
      "## 2. 运行验证模板",
      "",
      "```bash",
      "bash run_gromacs.sh",
      "```",
      "",
      "默认仅 CPU 运行；如 Linux 计算器上的 GROMACS 与 GPU 兼容，可设置：",
      "",
      "```bash",
      "GMX_MDRUN_FLAGS=\"-nb gpu -pme gpu\" bash run_gromacs.sh",
      "```",
      "",
      "## 3. 生成分析文件",
      "",
      "```bash",
      "bash analyze_gromacs.sh",
      "```",
      "",
      "若课题组已有分析脚本，可直接使用其标准 `.xvg` 输出。",
      "",
      "## 4. 打包结果并回传",
      "",
      "```bash",
      "tar -czf gromacs_results.tar.gz run/*.log run/*.xvg run/*.edr run/*.gro 2>/dev/null || true",
      "```",
      "",
      "至少上传包含 `.log` 与 `.xvg` 的结果归档；`.xtc/.trr` 轨迹不是首次验证必需文件。",
    ]),
    "check_gromacs.sh": textScript([
      "#!/usr/bin/env bash",
      "set -u",
      'GMX="${GMX_BIN:-}"',
      'if [ -z "$GMX" ]; then',
      '  if command -v gmx >/dev/null 2>&1; then GMX=gmx;',
      '  elif command -v gmx_mpi >/dev/null 2>&1; then GMX=gmx_mpi;',
      "  else echo '未找到 gmx 或 gmx_mpi'; exit 1; fi",
      "fi",
      'echo "GMX=$GMX"',
      '"$GMX" --version',
      "echo '--- CPU ---'",
      "nproc",
      "echo '--- GPU ---'",
      "nvidia-smi 2>/dev/null || echo '未检测到 nvidia-smi 或 GPU'",
      "echo '--- 常用工具 ---'",
      "for tool in obabel acpype python3 tar gzip; do command -v \"$tool\" 2>/dev/null || true; done",
    ]),
    "run_gromacs.sh": textScript([
      "#!/usr/bin/env bash",
      "set -euo pipefail",
      'GMX="${GMX_BIN:-}"',
      'if [ -z "$GMX" ]; then',
      '  if command -v gmx >/dev/null 2>&1; then GMX=gmx;',
      '  elif command -v gmx_mpi >/dev/null 2>&1; then GMX=gmx_mpi;',
      "  else echo '请先安装 GROMACS，或设置 GMX_BIN'; exit 1; fi",
      "fi",
      'MDRUN_FLAGS="${GMX_MDRUN_FLAGS:-}"',
      'MAXWARN="${GMX_MAXWARN:-0}"',
      'for f in prepared/system.gro prepared/topol.top mdp/em.mdp mdp/nvt.mdp mdp/npt.mdp mdp/md.mdp; do',
      '  [ -f "$f" ] || { echo "缺少 $f"; echo "请先按 README_LINUX.md 准备拓扑与体系"; exit 1; }',
      "done",
      'mkdir -p run',
      '"$GMX" grompp -f mdp/em.mdp -c prepared/system.gro -p prepared/topol.top -o run/em.tpr -maxwarn "$MAXWARN"',
      '"$GMX" mdrun -deffnm run/em $MDRUN_FLAGS',
      '"$GMX" grompp -f mdp/nvt.mdp -c run/em.gro -r run/em.gro -p prepared/topol.top -o run/nvt.tpr -maxwarn "$MAXWARN"',
      '"$GMX" mdrun -deffnm run/nvt $MDRUN_FLAGS',
      '"$GMX" grompp -f mdp/npt.mdp -c run/nvt.gro -r run/nvt.gro -t run/nvt.cpt -p prepared/topol.top -o run/npt.tpr -maxwarn "$MAXWARN"',
      '"$GMX" mdrun -deffnm run/npt $MDRUN_FLAGS',
      '"$GMX" grompp -f mdp/md.mdp -c run/npt.gro -t run/npt.cpt -p prepared/topol.top -o run/md.tpr -maxwarn "$MAXWARN"',
      '"$GMX" mdrun -deffnm run/md $MDRUN_FLAGS',
      "echo '验证模板运行完成。请执行 analyze_gromacs.sh，然后打包 .log/.xvg 回传。'",
    ]),
    "analyze_gromacs.sh": textScript([
      "#!/usr/bin/env bash",
      "set -uo pipefail",
      'GMX="${GMX_BIN:-}"',
      'if [ -z "$GMX" ]; then',
      '  if command -v gmx >/dev/null 2>&1; then GMX=gmx;',
      '  elif command -v gmx_mpi >/dev/null 2>&1; then GMX=gmx_mpi;',
      "  else echo '未找到 gmx'; exit 1; fi",
      "fi",
      '[ -f run/md.tpr ] && [ -f run/md.xtc ] || { echo "缺少 run/md.tpr 或 run/md.xtc"; exit 1; }',
      'printf "Backbone\\nBackbone\\n" | "$GMX" rms -s run/md.tpr -f run/md.xtc -o run/rmsd_backbone.xvg -tu ns || true',
      'printf "C-alpha\\n" | "$GMX" rmsf -s run/md.tpr -f run/md.xtc -o run/rmsf_ca.xvg -res || true',
      'printf "Protein\\n" | "$GMX" gyrate -s run/md.tpr -f run/md.xtc -o run/gyrate.xvg || true',
      "echo '分析文件已生成：run/rmsd_backbone.xvg, run/rmsf_ca.xvg, run/gyrate.xvg（若所选组存在）。'",
    ]),
    ...gromacsMdpFiles(),
    "prepared/README.txt":
      "在此目录放置课题组已验证流程生成的 system.gro 与 topol.top。网站不会自动生成配体拓扑。\n",
  };
  const archive = buildZip(entries);
  return {
    buffer: archive,
    manifest,
    candidateSnapshot,
  };
}

function buildHaddockPackage({
  project,
  structure,
  structureDownload,
  candidate,
  jobName,
  externalJobId,
  haddockVersion,
  notes,
}) {
  const candidateSnapshot = {
    id: candidate.id,
    externalCompoundId: candidate.external_compound_id,
    name: candidate.name || "",
    libraryName: candidate.library_name || "",
    smiles: candidate.smiles,
    drugclipScore: candidate.score,
    vinaDockingScore: candidate.vina_docking_score,
  };
  const manifest = {
    schema: "shaiyan.haddock.semi-auto-package.v1",
    generatedAt: nowIso(),
    mode: "manual_bridge",
    platform: "Public HADDOCK",
    job: {
      name: jobName,
      externalJobId: externalJobId || "",
      haddockVersion: haddockVersion || "待确认",
      notes: notes || "",
    },
    project: { id: project.id, code: project.code, name: project.name },
    target: {
      accession: project.target_accession,
      name: project.target_name,
      gene: project.gene_name || "",
    },
    structure: {
      id: project.structure_id,
      source: structure.source,
      method: structure.method,
      resolution: structure.resolution,
      downloadedFrom: structureDownload.downloadedFrom,
    },
    pocket: {
      label: project.pocket_label || "未指定（可选）",
      residues: project.pocket_residues || "未指定（可选）",
      note: project.pocket_note || "",
      source: project.pocket_source || "not_specified",
    },
    candidate: candidateSnapshot,
    disclaimer:
      "该压缩包用于人工桥接：包含蛋白结构、候选 SMILES、口袋约束说明与提交清单，不声称已通过公共 HADDOCK 输入格式验证。请按公共服务器当前版本要求由研究人员人工准备和提交。",
  };
  const entries = {
    "manifest.json": JSON.stringify(manifest, null, 2),
    [`protein/protein${structureDownload.ext}`]: structureDownload.buffer,
    "ligand/candidate.smi": `${candidate.smiles}\n`,
    "candidate.csv": `compound_id,external_compound_id,name,library_name,smiles,drugclip_score\n"${candidate.id}","${candidate.external_compound_id}","${candidate.name || ""}","${candidate.library_name || ""}","${candidate.smiles.replaceAll('"', '""')}",${candidate.score ?? ""}\n`,
    "pocket_constraints.txt": `口袋名称: ${project.pocket_label || "未指定（可选）"}\n关键残基: ${project.pocket_residues || "未指定（可选）"}\n备注: ${project.pocket_note || ""}\n来源: ${project.pocket_source || "not_specified"}\n`,
    "README_HADDOCK.md": textScript([
      "# 筛研 · HADDOCK 半自动提交材料",
      "",
      `任务：${jobName}`,
      `候选：${candidate.external_compound_id} · ${candidate.smiles}`,
      `目标版本：${haddockVersion || "请按公共服务器当前版本确认"}`,
      "",
      "## 重要边界",
      "",
      "本包用于人工桥接准备，不声称是可直接提交的官方 HADDOCK 输入包。公共 HADDOCK 的输入格式、参数和文件要求会随版本变化，请由研究人员按官网当前要求人工整理并提交。",
      "",
      "## 人工步骤",
      "",
      "1. 在项目结构、口袋和候选文件中核对蛋白、配体及口袋残基。",
      "2. 按公共 HADDOCK 当前版本要求准备蛋白/配体文件和约束。",
      "3. 每个候选单独提交一个任务，并在网站记录外部任务 ID。",
      "4. 下载完整结果压缩包后回到网站上传。",
      "5. 网站将检查模型、评分与簇信息；不会自动登录公共服务器。",
    ]),
  };
  return {
    buffer: buildZip(entries),
    manifest,
    candidateSnapshot,
  };
}

function checkLoginRateLimit(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(ip, { count: 0, resetAt: now + 15 * 60 * 1000 });
    return;
  }
  if (entry.count >= 12) {
    throw new ApiError(429, "LOGIN_RATE_LIMITED", "登录尝试过于频繁，请 15 分钟后再试");
  }
}

function recordLoginFailure(ip) {
  const entry = loginAttempts.get(ip) || { count: 0, resetAt: Date.now() + 15 * 60 * 1000 };
  entry.count += 1;
  loginAttempts.set(ip, entry);
}

async function handleApi(req, res, url, db) {
  const method = req.method || "GET";
  const pathname = url.pathname;

  if (method !== "GET" && method !== "HEAD") assertSameOrigin(req);

  if (pathname === "/api/health" && method === "GET") {
    const dbCheck = db.prepare("SELECT 1 AS ok").get();
    sendJson(res, 200, {
      data: {
        status: dbCheck?.ok === 1 ? "ok" : "degraded",
        database: "sqlite",
        storage: "local_filesystem",
        publicMode: config.PUBLIC_ACCESS,
        time: nowIso(),
      },
    });
    return;
  }

  if (pathname === "/api/auth/login" && method === "POST") {
    if (config.PUBLIC_ACCESS) {
      throw new ApiError(403, "PUBLIC_MODE_NO_LOGIN", "当前为公开免登录模式，无需登录");
    }
    const ip = clientIp(req);
    checkLoginRateLimit(ip);
    const body = await readJsonBody(req);
    const username = String(body.username || "").trim();
    const password = String(body.password || "");
    if (!username || !password) {
      throw new ApiError(400, "LOGIN_REQUIRED_FIELDS", "请输入用户名和密码");
    }
    const row = db.prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE").get(username);
    if (!row || !row.active || !verifyPassword(password, row.password_salt, row.password_hash)) {
      recordLoginFailure(ip);
      throw new ApiError(401, "INVALID_CREDENTIALS", "用户名或密码错误");
    }
    loginAttempts.delete(ip);
    const session = createSession(db, row.id, req);
    const loginAt = nowIso();
    db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(loginAt, row.id);
    row.last_login_at = loginAt;
    audit(db, req, publicUser(row), "auth.login", null, null);
    const maxAge = config.SESSION_DAYS * 86400;
    sendJson(
      res,
      200,
      { data: { user: publicUser(row), expiresAt: session.expiresAt } },
      { "Set-Cookie": sessionCookie(session.token, maxAge) },
    );
    return;
  }

  if (pathname === "/api/auth/logout" && method === "POST") {
    if (config.PUBLIC_ACCESS) {
      sendJson(res, 200, { data: { ok: true, publicMode: true } });
      return;
    }
    const session = getSession(db, req);
    if (session) audit(db, req, session.user, "auth.logout", null, null);
    deleteSession(db, req);
    sendJson(res, 200, { data: { ok: true } }, { "Set-Cookie": sessionCookie("", 0) });
    return;
  }

  if (pathname === "/api/auth/me" && method === "GET") {
    const session = requireUser(db, req);
    sendJson(res, 200, {
      data: {
        user: session.user,
        expiresAt: session.expiresAt,
        publicMode: config.PUBLIC_ACCESS,
      },
    });
    return;
  }

  if (pathname === "/api/auth/change-password" && method === "POST") {
    if (config.PUBLIC_ACCESS) {
      throw new ApiError(403, "PUBLIC_MODE_PASSWORD_DISABLED", "公开免登录模式不提供账号密码");
    }
    const session = requireUser(db, req);
    const body = await readJsonBody(req);
    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(session.user.id);
    if (!row || !verifyPassword(currentPassword, row.password_salt, row.password_hash)) {
      throw new ApiError(400, "CURRENT_PASSWORD_INCORRECT", "当前密码不正确");
    }
    const passwordError = validatePassword(newPassword);
    if (passwordError) throw new ApiError(400, "WEAK_PASSWORD", passwordError);
    const next = hashPassword(newPassword);
    db.prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?").run(
      next.hash,
      next.salt,
      session.user.id,
    );
    deleteUserSessions(db, session.user.id);
    const newSession = createSession(db, session.user.id, req);
    audit(db, req, session.user, "auth.change_password", null, null);
    sendJson(
      res,
      200,
      { data: { user: session.user, expiresAt: newSession.expiresAt } },
      { "Set-Cookie": sessionCookie(newSession.token, config.SESSION_DAYS * 86400) },
    );
    return;
  }

  if (pathname === "/api/integrations/status" && method === "GET") {
    requireUser(db, req);
    sendJson(res, 200, { data: { integrations: getIntegrationStatuses() } });
    return;
  }

  if (pathname === "/api/users" && method === "GET") {
    requireAdmin(db, req);
    const rows = db
      .prepare("SELECT * FROM users ORDER BY created_at ASC")
      .all()
      .map(publicUser);
    sendJson(res, 200, {
      data: {
        users: rows.map((item) => ({ ...item, roleLabel: ROLE_LABELS[item.role] || item.role })),
      },
    });
    return;
  }

  if (pathname === "/api/users" && method === "POST") {
    const session = requireAdmin(db, req);
    const body = await readJsonBody(req);
    const username = String(body.username || "").trim();
    const displayName = String(body.displayName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const role = body.role === "expert_admin" ? "expert_admin" : "researcher";
    const password = String(body.password || "");
    if (!/^[A-Za-z0-9_.-]{3,32}$/.test(username)) {
      throw new ApiError(400, "INVALID_USERNAME", "用户名需为 3–32 位字母、数字、点、短横线或下划线");
    }
    if (!displayName || displayName.length > 80) {
      throw new ApiError(400, "INVALID_DISPLAY_NAME", "请填写不超过 80 个字符的显示名称");
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ApiError(400, "INVALID_EMAIL", "邮箱格式不正确");
    }
    const passwordError = validatePassword(password);
    if (passwordError) throw new ApiError(400, "WEAK_PASSWORD", passwordError);
    const existing = db.prepare("SELECT 1 AS found FROM users WHERE username = ? COLLATE NOCASE").get(username);
    if (existing) throw new ApiError(409, "USERNAME_EXISTS", "该用户名已存在");
    const credentials = hashPassword(password);
    const id = randomId("usr_");
    const createdAt = nowIso();
    db.prepare(
      `INSERT INTO users
        (id, username, display_name, email, password_hash, password_salt, role, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    ).run(id, username, displayName, email, credentials.hash, credentials.salt, role, createdAt);
    audit(db, req, session.user, "user.create", null, { userId: id, username, role });
    const created = publicUser(db.prepare("SELECT * FROM users WHERE id = ?").get(id));
    sendJson(res, 201, {
      data: { user: { ...created, roleLabel: ROLE_LABELS[created.role] || created.role } },
    });
    return;
  }

  const userMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
  if (userMatch && method === "PATCH") {
    const session = requireAdmin(db, req);
    const targetId = decodeURIComponent(userMatch[1]);
    const target = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId);
    if (!target) throw new ApiError(404, "USER_NOT_FOUND", "用户不存在");
    const body = await readJsonBody(req);
    let nextRole = target.role;
    let nextActive = target.active;
    if (body.role !== undefined) {
      if (!["researcher", "expert_admin"].includes(body.role)) {
        throw new ApiError(400, "INVALID_ROLE", "角色无效");
      }
      nextRole = body.role;
    }
    if (body.active !== undefined) nextActive = body.active ? 1 : 0;
    if (target.id === session.user.id && (nextRole !== "expert_admin" || nextActive !== 1)) {
      throw new ApiError(409, "SELF_LOCKOUT", "不能停用自己或移除自己的管理员角色");
    }
    if (
      target.role === "expert_admin" &&
      target.active &&
      (nextRole !== "expert_admin" || !nextActive)
    ) {
      const activeAdmins = db
        .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'expert_admin' AND active = 1")
        .get().count;
      if (activeAdmins <= 1) {
        throw new ApiError(409, "LAST_ADMIN", "至少需要保留一名启用的专家/管理员");
      }
    }
    let nextCredentials = null;
    if (body.password !== undefined) {
      const passwordError = validatePassword(body.password);
      if (passwordError) throw new ApiError(400, "WEAK_PASSWORD", passwordError);
      if (target.id === session.user.id) {
        throw new ApiError(400, "USE_CHANGE_PASSWORD", "修改自己的密码请使用“修改密码”功能");
      }
      nextCredentials = hashPassword(body.password);
    }
    transaction(db, () => {
      db.prepare("UPDATE users SET role = ?, active = ? WHERE id = ?").run(
        nextRole,
        nextActive,
        targetId,
      );
      if (nextCredentials) {
        db.prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?").run(
          nextCredentials.hash,
          nextCredentials.salt,
          targetId,
        );
      }
    });
    if (!nextActive || nextCredentials) deleteUserSessions(db, targetId);
    audit(db, req, session.user, "user.update", null, {
      userId: targetId,
      role: nextRole,
      active: Boolean(nextActive),
      passwordReset: body.password !== undefined,
    });
    const updated = publicUser(db.prepare("SELECT * FROM users WHERE id = ?").get(targetId));
    sendJson(res, 200, {
      data: { user: { ...updated, roleLabel: ROLE_LABELS[updated.role] || updated.role } },
    });
    return;
  }

  if (pathname === "/api/targets/search" && method === "GET") {
    requireUser(db, req);
    const result = await searchTargets(url.searchParams.get("q") || "");
    sendJson(res, 200, { data: result });
    return;
  }

  if (pathname === "/api/projects" && method === "GET") {
    const session = requireUser(db, req);
    const rows = db
      .prepare(
        `SELECT p.*,
                creator.display_name AS created_by_name,
                sc.display_name AS structure_confirmed_by_name,
                pc.display_name AS pocket_confirmed_by_name,
                (SELECT COUNT(*) FROM manual_screening_jobs j
                 WHERE j.project_id = p.id AND j.status = 'validated') AS screening_validated_count,
                (SELECT COUNT(*) FROM manual_screening_candidates c
                 WHERE c.project_id = p.id AND c.selected = 1 AND c.is_valid = 1) AS selected_candidate_count,
                (SELECT COUNT(*) FROM haddock_jobs hj
                 WHERE hj.project_id = p.id AND hj.status = 'validated') AS haddock_validated_count,
                (SELECT COUNT(*) FROM project_hits ph WHERE ph.project_id = p.id) AS hit_count,
                (SELECT COUNT(*) FROM gromacs_jobs gj
                 WHERE gj.project_id = p.id AND gj.status = 'validated') AS gromacs_validated_count,
                (SELECT COUNT(*) FROM admet_jobs aj
                 WHERE aj.project_id = p.id AND aj.status = 'validated') AS admet_validated_count
         FROM projects p
         JOIN users creator ON creator.id = p.created_by
         LEFT JOIN users sc ON sc.id = p.structure_confirmed_by
         LEFT JOIN users pc ON pc.id = p.pocket_confirmed_by
         ORDER BY p.updated_at DESC`,
      )
      .all();
    const projects = rows.map((row) => {
      const project = mapProject(row);
      project.fileCount = db
        .prepare("SELECT COUNT(*) AS count FROM files WHERE project_id = ?")
        .get(row.id).count;
      return project;
    });
    sendJson(res, 200, {
      data: {
        projects,
        viewer: session.user,
        integrations: getIntegrationStatuses(),
      },
    });
    return;
  }

  if (pathname === "/api/projects" && method === "POST") {
    const session = requireUser(db, req);
    const body = await readJsonBody(req);
    const accession = String(body.targetAccession || "").trim().toUpperCase();
    const name = String(body.name || "").trim();
    if (!accession) throw new ApiError(400, "TARGET_REQUIRED", "请选择 UniProt 靶点");
    const record = await getUniProtRecord(accession);
    const target = normalizeUniProt(record);
    const finalName = name || `${target.gene || target.name} 筛选项目`;
    if (finalName.length < 2 || finalName.length > 120) {
      throw new ApiError(400, "INVALID_PROJECT_NAME", "项目名称需为 2–120 个字符");
    }
    const id = randomId("prj_");
    const code = generateProjectCode(db);
    const now = nowIso();
    db.prepare(
      `INSERT INTO projects
        (id, code, name, target_accession, target_id, target_name, gene_name, organism,
         target_length, target_snapshot_json, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      code,
      finalName,
      target.accession,
      target.uniprotId,
      target.name,
      target.gene,
      target.organism,
      target.length,
      JSON.stringify(target),
      session.user.id,
      now,
      now,
    );
    audit(db, req, session.user, "project.create", id, {
      name: finalName,
      targetAccession: target.accession,
    });
    sendJson(res, 201, { data: { project: mapProject(projectRow(db, id)) } });
    return;
  }

  const projectMatch = pathname.match(/^\/api\/projects\/([^/]+)$/);
  if (projectMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(projectMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    sendJson(res, 200, {
      data: {
        project: mapProject(project),
        files: listFiles(db, project.id),
        audit: listAudit(db, project.id, 60),
        screeningJobs: listManualJobs(db, project.id),
        pocketJobs: listPocketJobs(db, project.id),
        gromacsJobs: listGromacsJobs(db, project.id),
        admetJobs: listAdmetJobs(db, project.id),
        hdockJobs: listHdockJobs(db, project.id),
        haddockJobs: listHaddockJobs(db, project.id),
        hits: listProjectHits(db, project.id),
        haddockRanking: listHaddockRanking(db, project.id),
      },
    });
    return;
  }

  const structuresMatch = pathname.match(/^\/api\/projects\/([^/]+)\/structures$/);
  if (structuresMatch && method === "GET") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(structuresMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const snapshot = await syncStructures(db, req, session.user, project, {
      force: url.searchParams.get("refresh") === "1",
      auditFetch: url.searchParams.get("refresh") === "1",
    });
    const refreshedProject = projectRow(db, project.id);
    sendJson(res, 200, {
      data: {
        project: mapProject(refreshedProject),
        structures: snapshot.structures,
        source: snapshot.source,
        fetchedAt: snapshot.fetchedAt,
      },
    });
    return;
  }

  const confirmStructureMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/structures\/([^/]+)\/confirm$/,
  );
  if (confirmStructureMatch && method === "POST") {
    const session = requireUser(db, req);
    const projectId = decodeURIComponent(confirmStructureMatch[1]);
    const structureId = decodeURIComponent(confirmStructureMatch[2]);
    const project = projectRow(db, projectId);
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const structure = db
      .prepare("SELECT * FROM structures WHERE project_id = ? AND structure_id = ?")
      .get(projectId, structureId);
    if (!structure) {
      throw new ApiError(404, "STRUCTURE_NOT_FOUND", "项目中不存在该结构候选，请先刷新公开数据");
    }
    if (structure.grade !== "green" && session.user.role !== "expert_admin") {
      throw new ApiError(403, "EXPERT_REQUIRED", "该结构属于黄灯候选，需要专家/管理员确认");
    }
    if (project.structure_id && project.structure_id !== structureId) {
      const downstreamJobs = db
        .prepare("SELECT COUNT(*) AS count FROM manual_screening_jobs WHERE project_id = ?")
        .get(projectId).count;
      if (downstreamJobs > 0) {
        throw new ApiError(
          409,
          "DOWNSTREAM_RECORDS_EXIST",
          "该项目已有 DrugCLIP 人工任务，不能直接更改已确认结构；请新建项目以保持证据链一致",
        );
      }
    }
    const now = nowIso();
    const invalidatesPocket = Boolean(
      project.structure_id && project.structure_id !== structureId && project.pocket_confirmed_at,
    );
    if (invalidatesPocket) {
      db.prepare(
        `UPDATE projects
         SET structure_id = ?, structure_confirmed_by = ?, structure_confirmed_at = ?, updated_at = ?,
             pocket_label = NULL, pocket_residues = NULL, pocket_note = NULL,
             pocket_confirmed_by = NULL, pocket_confirmed_at = NULL
         WHERE id = ?`,
      ).run(structureId, session.user.id, now, now, projectId);
    } else {
      db.prepare(
        `UPDATE projects
         SET structure_id = ?, structure_confirmed_by = ?, structure_confirmed_at = ?, updated_at = ?
         WHERE id = ?`,
      ).run(structureId, session.user.id, now, now, projectId);
    }
    audit(db, req, session.user, "structure.confirm", projectId, {
      structureId,
      source: structure.source,
      grade: structure.grade,
      invalidatedPreviousPocket: invalidatesPocket,
    });
    sendJson(res, 200, {
      data: {
        project: mapProject(projectRow(db, projectId)),
        structure: mapStructure(structure, structureId),
      },
    });
    return;
  }

  const pocketMatch = pathname.match(/^\/api\/projects\/([^/]+)\/pocket$/);
  if (pocketMatch && method === "POST") {
    const session = requireUser(db, req);
    const projectId = decodeURIComponent(pocketMatch[1]);
    const project = projectRow(db, projectId);
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    if (!project.structure_id) {
      throw new ApiError(409, "STRUCTURE_NOT_CONFIRMED", "请先确认蛋白质结构");
    }
    const body = await readJsonBody(req);
    const label = String(body.label || "").trim();
    const residues = String(body.residues || "").trim();
    const note = String(body.note || "").trim();
    if (!label || label.length > 120) {
      throw new ApiError(400, "INVALID_POCKET_LABEL", "请填写不超过 120 个字符的口袋名称");
    }
    if (!residues || residues.length > 600) {
      throw new ApiError(400, "INVALID_POCKET_RESIDUES", "请填写关键残基，长度不超过 600 个字符");
    }
    if (note.length > 3000) {
      throw new ApiError(400, "POCKET_NOTE_TOO_LONG", "确认依据不能超过 3000 个字符");
    }
    if (project.pocket_confirmed_at) {
      const downstreamJobs = db
        .prepare("SELECT COUNT(*) AS count FROM manual_screening_jobs WHERE project_id = ?")
        .get(projectId).count;
      const changed =
        label !== (project.pocket_label || "") ||
        residues !== (project.pocket_residues || "") ||
        note !== (project.pocket_note || "");
      if (downstreamJobs > 0 && changed) {
        throw new ApiError(
          409,
          "DOWNSTREAM_RECORDS_EXIST",
          "该项目已有 DrugCLIP 人工任务，不能直接改写口袋记录；请新建项目以保持证据链一致",
        );
      }
    }
    const now = nowIso();
    db.prepare(
      `UPDATE projects
       SET pocket_label = ?, pocket_residues = ?, pocket_note = ?,
           pocket_source = 'manual_record', pocket_confirmed_by = ?, pocket_confirmed_at = ?, updated_at = ?
       WHERE id = ?`,
    ).run(label, residues, note, session.user.id, now, now, projectId);
    audit(db, req, session.user, "pocket.confirm_manual", projectId, {
      label,
      residues,
      source: "manual_record",
    });
    sendJson(res, 200, { data: { project: mapProject(projectRow(db, projectId)) } });
    return;
  }

  const filesMatch = pathname.match(/^\/api\/projects\/([^/]+)\/files$/);
  if (filesMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(filesMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    sendJson(res, 200, { data: { files: listFiles(db, project.id), categories: FILE_CATEGORIES } });
    return;
  }

  if (filesMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(filesMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const category = String(url.searchParams.get("category") || "other");
    if (!FILE_CATEGORIES[category]) throw new ApiError(400, "INVALID_FILE_CATEGORY", "文件分类无效");
    const originalName = String(url.searchParams.get("filename") || "未命名文件").trim();
    if (!originalName || originalName.length > 240) {
      throw new ApiError(400, "INVALID_FILENAME", "文件名需为 1–240 个字符");
    }
    const declaredLength = Number(req.headers["content-length"] || 0);
    if (declaredLength > config.MAX_UPLOAD_BYTES) {
      throw new ApiError(413, "FILE_TOO_LARGE", "单个文件不能超过 50 MB");
    }
    const id = randomId("file_");
    const rawExt = path.extname(originalName).toLowerCase();
    const ext = /^\.[a-z0-9]{1,10}$/.test(rawExt) ? rawExt : "";
    const storedName = `${id}${ext}`;
    const finalPath = path.join(config.UPLOAD_DIR, storedName);
    const tempPath = `${finalPath}.part`;
    const hash = crypto.createHash("sha256");
    let size = 0;
    const limiter = new Transform({
      transform(chunk, encoding, callback) {
        size += chunk.length;
        if (size > config.MAX_UPLOAD_BYTES) {
          callback(new ApiError(413, "FILE_TOO_LARGE", "单个文件不能超过 50 MB"));
          return;
        }
        hash.update(chunk);
        callback(null, chunk);
      },
    });
    try {
      await pipeline(req, limiter, fs.createWriteStream(tempPath, { flags: "wx" }));
      if (size === 0) throw new ApiError(400, "EMPTY_FILE", "不能上传空文件");
      fs.renameSync(tempPath, finalPath);
      const sha256 = hash.digest("hex");
      const createdAt = nowIso();
      db.prepare(
        `INSERT INTO files
          (id, project_id, category, original_name, stored_name, mime_type, size, sha256, uploaded_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        project.id,
        category,
        originalName,
        storedName,
        String(req.headers["content-type"] || "application/octet-stream").slice(0, 120),
        size,
        sha256,
        session.user.id,
        createdAt,
      );
      db.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").run(createdAt, project.id);
      audit(db, req, session.user, "file.upload", project.id, {
        fileId: id,
        originalName,
        category,
        size,
        sha256,
      });
      sendJson(res, 201, { data: { file: mapFile(getFileRow(db, id)) } });
    } catch (error) {
      for (const filePath of [tempPath, finalPath]) {
        try {
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        } catch {
          // Best-effort cleanup for interrupted uploads.
        }
      }
      throw error;
    }
    return;
  }

  const fileMatch = pathname.match(/^\/api\/files\/([^/]+)$/);
  if (fileMatch && method === "DELETE") {
    if (config.PUBLIC_ACCESS) {
      throw new ApiError(403, "PUBLIC_FILE_DELETE_DISABLED", "公开模式禁止匿名删除项目文件");
    }
    const session = requireUser(db, req);
    const fileId = decodeURIComponent(fileMatch[1]);
    const file = getFileRow(db, fileId);
    if (!file) throw new ApiError(404, "FILE_NOT_FOUND", "文件不存在");
    if (file.uploaded_by !== session.user.id && session.user.role !== "expert_admin") {
      throw new ApiError(403, "FILE_DELETE_FORBIDDEN", "只能删除自己上传的文件，或由管理员删除");
    }
    db.prepare("DELETE FROM files WHERE id = ?").run(fileId);
    const storedPath = path.join(config.UPLOAD_DIR, path.basename(file.stored_name));
    try {
      if (fs.existsSync(storedPath)) fs.unlinkSync(storedPath);
    } catch (error) {
      console.error("Failed to remove stored file after database delete", error);
    }
    audit(db, req, session.user, "file.delete", file.project_id, {
      fileId,
      originalName: file.original_name,
    });
    sendJson(res, 200, { data: { ok: true } });
    return;
  }

  const downloadMatch = pathname.match(/^\/api\/files\/([^/]+)\/download$/);
  if (downloadMatch && method === "GET") {
    requireUser(db, req);
    const file = getFileRow(db, decodeURIComponent(downloadMatch[1]));
    if (!file) throw new ApiError(404, "FILE_NOT_FOUND", "文件不存在");
    const storedPath = path.join(config.UPLOAD_DIR, path.basename(file.stored_name));
    if (!fs.existsSync(storedPath)) {
      throw new ApiError(410, "FILE_CONTENT_MISSING", "文件记录存在，但本地文件内容已丢失");
    }
    setSecurityHeaders(res);
    res.writeHead(200, {
      "Content-Type": file.mime_type || "application/octet-stream",
      "Content-Length": fs.statSync(storedPath).size,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.original_name)}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    fs.createReadStream(storedPath).pipe(res);
    return;
  }

  const auditMatch = pathname.match(/^\/api\/projects\/([^/]+)\/audit$/);
  if (auditMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(auditMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    sendJson(res, 200, { data: { audit: listAudit(db, project.id, 150) } });
    return;
  }

  const candidatesAllMatch = pathname.match(/^\/api\/projects\/([^/]+)\/candidates$/);
  if (candidatesAllMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(candidatesAllMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    sendJson(res, 200, {
      data: {
        mode: "manual_bridge",
        platform: "DrugCLIP",
        candidates: listAllManualCandidates(db, project.id),
        jobs: listManualJobs(db, project.id),
      },
    });
    return;
  }

  const screeningJobsMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/screening\/jobs$/,
  );
  if (screeningJobsMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(screeningJobsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    sendJson(res, 200, {
      data: {
        jobs: listManualJobs(db, project.id),
        integration: getIntegration("genomescreendb"),
      },
    });
    return;
  }

  if (screeningJobsMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(screeningJobsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    if (!project.structure_id) {
      throw new ApiError(409, "STRUCTURE_NOT_CONFIRMED", "请先确认真实蛋白质结构");
    }
    const body = await readJsonBody(req);
    const jobName = String(body.jobName || "").trim();
    const externalJobId = String(body.externalJobId || "").trim();
    const screeningModel = String(body.screeningModel || "").trim();
    const moleculeLibrary =
      String(body.moleculeLibrary || "Drug The Whole Genome").trim() ||
      "Drug The Whole Genome";
    const notes = String(body.notes || "").trim();
    const topK = body.topK === undefined || body.topK === null || body.topK === ""
      ? null
      : Number(body.topK);
    if (jobName.length < 2 || jobName.length > 160) {
      throw new ApiError(400, "INVALID_JOB_NAME", "任务名称需为 2–160 个字符");
    }
    if (!externalJobId || externalJobId.length > 160) {
      throw new ApiError(400, "INVALID_EXTERNAL_JOB_ID", "请填写 DrugCLIP 页面显示的任务 ID");
    }
    if (!screeningModel || screeningModel.length > 120) {
      throw new ApiError(400, "INVALID_SCREENING_MODEL", "请填写 DrugCLIP 使用的筛选模型");
    }
    if (moleculeLibrary.length > 160) {
      throw new ApiError(400, "INVALID_MOLECULE_LIBRARY", "分子库名称不能超过 160 个字符");
    }
    if (topK !== null && (!Number.isInteger(topK) || topK < 1 || topK > 10000)) {
      throw new ApiError(400, "INVALID_TOP_K", "Top-K 需为 1–10000 的整数");
    }
    if (notes.length > 3000) {
      throw new ApiError(400, "JOB_NOTES_TOO_LONG", "备注不能超过 3000 个字符");
    }
    const duplicate = db
      .prepare(
        "SELECT id FROM manual_screening_jobs WHERE project_id = ? AND external_job_id = ?",
      )
      .get(project.id, externalJobId);
    if (duplicate) {
      throw new ApiError(409, "EXTERNAL_JOB_ID_EXISTS", "该项目已记录相同的 DrugCLIP 任务 ID");
    }
    const id = randomId("dljob_");
    const now = nowIso();
    const status = body.status === "prepared" ? "prepared" : "submitted";
    db.prepare(
      `INSERT INTO manual_screening_jobs
        (id, project_id, platform, external_job_id, job_name, molecule_library,
         screening_model, top_k, status, notes, metadata_json, created_by,
         created_at, submitted_at, updated_at)
       VALUES (?, ?, 'drugclip', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      project.id,
      externalJobId,
      jobName,
      moleculeLibrary,
      screeningModel,
      topK,
      status,
      notes,
      JSON.stringify({
        mode: "manual_bridge",
        platform: "DrugCLIP",
        recordedAt: now,
        structureId: project.structure_id,
        pocket: {
          label: project.pocket_label || "未指定（可选）",
          residues: project.pocket_residues || "未指定（可选）",
        },
      }),
      session.user.id,
      now,
      status === "submitted" ? now : null,
      now,
    );
    audit(db, req, session.user, "drugclip.job_create", project.id, {
      jobId: id,
      externalJobId,
      jobName,
      moleculeLibrary,
      screeningModel,
      topK,
    });
    sendJson(res, 201, {
      data: {
        job: mapManualJob(manualJobRow(db, project.id, id)),
        jobs: listManualJobs(db, project.id),
      },
    });
    return;
  }

  const screeningJobMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/screening\/jobs\/([^/]+)$/,
  );
  if (screeningJobMatch && method === "PATCH") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(screeningJobMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const jobId = decodeURIComponent(screeningJobMatch[2]);
    const existing = db
      .prepare("SELECT * FROM manual_screening_jobs WHERE id = ? AND project_id = ?")
      .get(jobId, project.id);
    if (!existing) throw new ApiError(404, "SCREENING_JOB_NOT_FOUND", "人工筛选任务不存在");
    const body = await readJsonBody(req);
    const jobName = String(body.jobName ?? existing.job_name).trim();
    const externalJobId = String(body.externalJobId ?? existing.external_job_id ?? "").trim();
    const screeningModel = String(body.screeningModel ?? existing.screening_model).trim();
    const moleculeLibrary = String(
      body.moleculeLibrary ?? existing.molecule_library,
    ).trim();
    const notes = String(body.notes ?? existing.notes ?? "").trim();
    const topK =
      body.topK === undefined
        ? existing.top_k
        : body.topK === null || body.topK === ""
          ? null
          : Number(body.topK);
    if (jobName.length < 2 || jobName.length > 160) {
      throw new ApiError(400, "INVALID_JOB_NAME", "任务名称需为 2–160 个字符");
    }
    if (!externalJobId || externalJobId.length > 160) {
      throw new ApiError(400, "INVALID_EXTERNAL_JOB_ID", "请填写 DrugCLIP 任务 ID");
    }
    if (!screeningModel || screeningModel.length > 120) {
      throw new ApiError(400, "INVALID_SCREENING_MODEL", "请填写筛选模型");
    }
    if (topK !== null && (!Number.isInteger(topK) || topK < 1 || topK > 10000)) {
      throw new ApiError(400, "INVALID_TOP_K", "Top-K 需为 1–10000 的整数");
    }
    const duplicate = db
      .prepare(
        "SELECT id FROM manual_screening_jobs WHERE project_id = ? AND external_job_id = ? AND id <> ?",
      )
      .get(project.id, externalJobId, jobId);
    if (duplicate) {
      throw new ApiError(409, "EXTERNAL_JOB_ID_EXISTS", "相同任务 ID 已被记录");
    }
    const now = nowIso();
    db.prepare(
      `UPDATE manual_screening_jobs
       SET external_job_id = ?, job_name = ?, molecule_library = ?, screening_model = ?,
           top_k = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      externalJobId,
      jobName,
      moleculeLibrary || "Drug The Whole Genome",
      screeningModel,
      topK,
      notes,
      now,
      jobId,
    );
    audit(db, req, session.user, "drugclip.job_update", project.id, {
      jobId,
      externalJobId,
    });
    sendJson(res, 200, {
      data: { job: mapManualJob(manualJobRow(db, project.id, jobId)) },
    });
    return;
  }

  const screeningCandidatesMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/screening\/jobs\/([^/]+)\/candidates$/,
  );
  if (screeningCandidatesMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(screeningCandidatesMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const jobId = decodeURIComponent(screeningCandidatesMatch[2]);
    const job = manualJobRow(db, project.id, jobId);
    if (!job) throw new ApiError(404, "SCREENING_JOB_NOT_FOUND", "人工筛选任务不存在");
    const candidates = listManualCandidates(db, project.id, jobId, 500);
    sendJson(res, 200, {
      data: {
        job: mapManualJob(job),
        candidates,
        total: job.candidate_count,
        selectedTotal: projectRow(db, project.id).selected_candidate_count,
        limit: 500,
        validation: parseJson(job.metadata_json, null)?.validation || null,
      },
    });
    return;
  }

  const screeningMaterialMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/screening\/drugclip\/material$/,
  );
  if (screeningMaterialMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(screeningMaterialMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    if (!project.structure_id) {
      throw new ApiError(409, "STRUCTURE_NOT_CONFIRMED", "请先确认结构");
    }
    const structure = db
      .prepare("SELECT * FROM structures WHERE project_id = ? AND structure_id = ?")
      .get(project.id, project.structure_id);
    if (!structure) throw new ApiError(404, "STRUCTURE_NOT_FOUND", "找不到已确认结构快照");
    const metadata = parseJson(structure.metadata_json, {});
    const downloadCandidates = metadata.pdbUrl
      ? [metadata.pdbUrl]
      : [
          `https://files.rcsb.org/download/${project.structure_id}.pdb`,
          `https://files.rcsb.org/download/${project.structure_id}.cif`,
        ];
    let structureText = "";
    let structureUrl = "";
    let structureExt = ".pdb";
    let lastDownloadError = null;
    for (const candidateUrl of downloadCandidates) {
      try {
        structureText = await fetchText(candidateUrl, {
          source: `结构文件 ${project.structure_id} `,
          timeout: 30000,
        });
        structureUrl = candidateUrl;
        structureExt = candidateUrl.toLowerCase().endsWith(".cif") ? ".cif" : ".pdb";
        break;
      } catch (error) {
        lastDownloadError = error;
      }
    }
    if (!structureText || structureText.trim().length < 50) {
      throw new ApiError(
        502,
        "STRUCTURE_FILE_UNAVAILABLE",
        `无法从原始数据库下载结构文件：${lastDownloadError?.message || "内容为空"}`,
      );
    }
    const safeCode = project.code.replace(/[^A-Za-z0-9_-]/g, "_");
    const structureBuffer = Buffer.from(structureText, "utf8");
    const structureFile = storeGeneratedFile(db, {
      projectId: project.id,
      category: "drugclip_input",
      originalName: `${safeCode}_${project.structure_id}_protein${structureExt}`,
      buffer: structureBuffer,
      mimeType: structureExt === ".cif" ? "chemical/x-cif" : "chemical/x-pdb",
      userId: session.user.id,
    });
    const manifest = {
      schema: "shaiyan.drugclip.manual-material.v1",
      generatedAt: nowIso(),
      mode: "manual_bridge",
      platform: "DrugCLIP",
      entryUrl: "https://drugclip.com/index",
      project: {
        id: project.id,
        code: project.code,
        name: project.name,
      },
      target: {
        accession: project.target_accession,
        name: project.target_name,
        gene: project.gene_name || "",
        organism: project.organism,
      },
      structure: {
        id: project.structure_id,
        source: structure.source,
        method: structure.method,
        resolution: structure.resolution,
        originalUrl: structure.url,
        downloadedFrom: structureUrl,
        file: {
          id: structureFile.id,
          originalName: structureFile.originalName,
          sha256: structureFile.sha256,
          size: structureFile.size,
        },
      },
      pocket: {
        label: project.pocket_label || "未指定（可选）",
        residues: project.pocket_residues || "未指定（可选）",
        note: project.pocket_note || "",
        confirmedBy: project.pocket_confirmed_at ? session.user.displayName : null,
        confirmedAt: project.pocket_confirmed_at || null,
      },
      submission: {
        recommendedLibrary: "Drug The Whole Genome",
        requiredRecordingFields: [
          "DrugCLIP 页面显示的任务 ID",
          "任务名称",
          "筛选模型",
          "Top-K",
          "提交时间",
          "结果导出文件",
        ],
        noCredentialSharing: true,
        note:
          "研究人员自行在官方页面登录并提交任务。本系统不保存 DrugCLIP 密码，不调用未公开接口。",
      },
    };
    const manifestBuffer = Buffer.from(JSON.stringify(manifest, null, 2), "utf8");
    const manifestFile = storeGeneratedFile(db, {
      projectId: project.id,
      category: "drugclip_input",
      originalName: `${safeCode}_drugclip_manifest.json`,
      buffer: manifestBuffer,
      mimeType: "application/json; charset=utf-8",
      userId: session.user.id,
    });
    const now = nowIso();
    db.prepare(
      `UPDATE manual_screening_jobs
       SET material_manifest_file_id = ?, updated_at = ?
       WHERE project_id = ? AND status IN ('prepared', 'submitted') AND material_manifest_file_id IS NULL`,
    ).run(manifestFile.id, now, project.id);
    audit(db, req, session.user, "drugclip.material_prepare", project.id, {
      structureId: project.structure_id,
      proteinFileId: structureFile.id,
      proteinFileSha256: structureFile.sha256,
      manifestFileId: manifestFile.id,
    });
    sendJson(res, 200, {
      data: {
        material: manifest,
        files: [structureFile, manifestFile],
        jobs: listManualJobs(db, project.id),
      },
    });
    return;
  }

  const screeningExportMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/screening\/jobs\/([^/]+)\/export$/,
  );
  if (screeningExportMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(screeningExportMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const jobId = decodeURIComponent(screeningExportMatch[2]);
    const job = db
      .prepare("SELECT * FROM manual_screening_jobs WHERE id = ? AND project_id = ?")
      .get(jobId, project.id);
    if (!job) throw new ApiError(404, "SCREENING_JOB_NOT_FOUND", "人工筛选任务不存在");
    const originalName = String(url.searchParams.get("filename") || "drugclip_export.csv").trim();
    if (!originalName || originalName.length > 240) {
      throw new ApiError(400, "INVALID_FILENAME", "结果文件名无效");
    }
    const mimeType = String(
      req.headers["content-type"] || "application/octet-stream",
    ).slice(0, 120);
    const stored = await streamRequestToDisk(req, originalName);
    const duplicate = db
      .prepare(
        `SELECT id, external_job_id FROM manual_screening_jobs
         WHERE project_id = ? AND export_sha256 = ? AND id <> ? AND status = 'validated'`,
      )
      .get(project.id, stored.sha256, jobId);
    if (duplicate) {
      try {
        fs.unlinkSync(stored.finalPath);
      } catch {
        // Best-effort cleanup.
      }
      throw new ApiError(409, "DUPLICATE_EXPORT", "相同结果文件已经被另一个任务导入", {
        existingJobId: duplicate.id,
        existingExternalJobId: duplicate.external_job_id,
      });
    }
    let buffer;
    try {
      buffer = fs.readFileSync(stored.finalPath);
    } catch {
      throw new ApiError(500, "UPLOAD_READ_FAILED", "无法读取已上传的结果文件");
    }
    let normalized;
    let parsedRaw;
    try {
      parsedRaw = parseExportBuffer(buffer, originalName);
      normalized = normalizeScreeningRows(parsedRaw.rows, {
        jobName: job.job_name,
        defaultLibrary: job.molecule_library,
      });
    } catch (error) {
      if (!(error instanceof ExportParseError)) throw error;
      const rejectedFile = registerStreamedFile(db, {
        stored,
        projectId: project.id,
        category: "drugclip_export",
        originalName,
        mimeType,
        userId: session.user.id,
      });
      const now = nowIso();
      const previousMetadata = parseJson(job.metadata_json, {});
      db.prepare(
        `UPDATE manual_screening_jobs
         SET status = 'rejected', export_file_id = ?, export_sha256 = ?, row_count = NULL,
             valid_row_count = NULL, error_message = ?, metadata_json = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        rejectedFile.id,
        stored.sha256,
        error.message,
        JSON.stringify({
          ...previousMetadata,
          lastRejectedUpload: {
            at: now,
            fileName: originalName,
            sha256: stored.sha256,
            code: error.code,
            message: error.message,
            details: error.details || null,
          },
        }),
        now,
        jobId,
      );
      audit(db, req, session.user, "drugclip.export_rejected", project.id, {
        jobId,
        externalJobId: job.external_job_id,
        originalName,
        sha256: stored.sha256,
        code: error.code,
        message: error.message,
      });
      throw new ApiError(422, error.code, error.message, {
        ...(error.details || {}),
        jobId,
        status: "rejected",
      });
    }

    const exportFile = registerStreamedFile(db, {
      stored,
      projectId: project.id,
      category: "drugclip_export",
      originalName,
      mimeType,
      userId: session.user.id,
    });
    const now = nowIso();
    const validation = {
      ...normalized.validation,
      format: parsedRaw.format,
      sourceName: parsedRaw.sourceName,
      archiveEntry: parsedRaw.archiveEntry || null,
      sha256: stored.sha256,
      validatedAt: now,
      validatedBy: {
        id: session.user.id,
        displayName: session.user.displayName,
      },
    };
    const previousMetadata = parseJson(job.metadata_json, {});
    transaction(db, () => {
      db.prepare(
        `UPDATE manual_screening_jobs
         SET status = 'validated', export_file_id = ?, export_sha256 = ?,
             row_count = ?, valid_row_count = ?, error_message = NULL,
             metadata_json = ?, submitted_at = COALESCE(submitted_at, ?), updated_at = ?
         WHERE id = ?`,
      ).run(
        exportFile.id,
        stored.sha256,
        normalized.validation.totalRows,
        normalized.validation.validRows,
        JSON.stringify({ ...previousMetadata, validation }),
        now,
        now,
        jobId,
      );
      db.prepare("DELETE FROM manual_screening_candidates WHERE job_id = ?").run(jobId);
      const insertCandidate = db.prepare(
        `INSERT INTO manual_screening_candidates
          (id, job_id, project_id, row_index, external_compound_id, name, library_name,
           smiles, score, rank, vina_docking_score, raw_json, is_valid, validation_message,
           selected, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      );
      normalized.candidates.forEach((candidate) => {
        insertCandidate.run(
          randomId("cand_"),
          jobId,
          project.id,
          candidate.rowIndex,
          candidate.externalCompoundId,
          candidate.name,
          candidate.libraryName,
          candidate.smiles,
          candidate.score,
          candidate.rank,
          candidate.vinaDockingScore,
          JSON.stringify(candidate.raw),
          candidate.isValid ? 1 : 0,
          candidate.validationMessage,
          now,
        );
      });
      db.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").run(now, project.id);
    });
    audit(db, req, session.user, "drugclip.export_import", project.id, {
      jobId,
      externalJobId: job.external_job_id,
      originalName,
      sha256: stored.sha256,
      totalRows: normalized.validation.totalRows,
      validRows: normalized.validation.validRows,
      invalidRows: normalized.validation.invalidRows,
      format: parsedRaw.format,
    });
    sendJson(res, 201, {
      data: {
        job: mapManualJob(manualJobRow(db, project.id, jobId)),
        candidates: listManualCandidates(db, project.id, jobId, 500),
        total: normalized.validation.totalRows,
        selectedTotal: projectRow(db, project.id).selected_candidate_count,
        validation,
      },
    });
    return;
  }

  const candidateSelectionMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/screening\/candidates\/([^/]+)\/selection$/,
  );
  if (candidateSelectionMatch && method === "PATCH") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(candidateSelectionMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const candidateId = decodeURIComponent(candidateSelectionMatch[2]);
    const candidate = db
      .prepare(
        "SELECT * FROM manual_screening_candidates WHERE id = ? AND project_id = ?",
      )
      .get(candidateId, project.id);
    if (!candidate) throw new ApiError(404, "CANDIDATE_NOT_FOUND", "候选化合物不存在");
    if (!candidate.is_valid) {
      throw new ApiError(409, "CANDIDATE_INVALID", "该行存在字段问题，不能选入后续流程");
    }
    const body = await readJsonBody(req);
    const selected = Boolean(body.selected);
    if (selected && !candidate.selected) {
      const selectedCount = Number(project.selected_candidate_count || 0);
      if (selectedCount >= 10) {
        throw new ApiError(
          409,
          "MAX_SELECTED_CANDIDATES",
          "最多选择 10 个候选进入后续流程，请先取消 1 个已选候选",
        );
      }
    }
    const now = nowIso();
    db.prepare(
      `UPDATE manual_screening_candidates
       SET selected = ?, selected_by = ?, selected_at = ?
       WHERE id = ?`,
    ).run(selected ? 1 : 0, selected ? session.user.id : null, selected ? now : null, candidateId);
    db.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").run(now, project.id);
    audit(db, req, session.user, "drugclip.candidate_selection", project.id, {
      candidateId,
      externalCompoundId: candidate.external_compound_id,
      selected,
    });
    const fresh = db
      .prepare(
        `SELECT c.*, u.display_name AS selected_by_name
         FROM manual_screening_candidates c
         LEFT JOIN users u ON u.id = c.selected_by
         WHERE c.id = ?`,
      )
      .get(candidateId);
    sendJson(res, 200, {
      data: {
        candidate: mapManualCandidate(fresh),
        project: mapProject(projectRow(db, project.id)),
        selectedTotal: projectRow(db, project.id).selected_candidate_count,
      },
    });
    return;
  }

  const pocketJobsMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/pocket-prediction\/jobs$/,
  );
  if (pocketJobsMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(pocketJobsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    sendJson(res, 200, { data: { jobs: listPocketJobs(db, project.id) } });
    return;
  }

  if (pocketJobsMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(pocketJobsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    if (!project.structure_id) {
      throw new ApiError(409, "STRUCTURE_NOT_CONFIRMED", "请先确认蛋白质结构");
    }
    const body = await readJsonBody(req);
    const tool = String(body.tool || "").toLowerCase();
    if (!["fpocket", "p2rank"].includes(tool)) {
      throw new ApiError(400, "INVALID_POCKET_TOOL", "口袋预测工具必须是 fpocket 或 p2rank");
    }
    const notes = String(body.notes || "").trim();
    if (notes.length > 3000) {
      throw new ApiError(400, "NOTES_TOO_LONG", "备注不能超过 3000 个字符");
    }
    const structure = db
      .prepare("SELECT * FROM structures WHERE project_id = ? AND structure_id = ?")
      .get(project.id, project.structure_id);
    if (!structure) throw new ApiError(404, "STRUCTURE_NOT_FOUND", "找不到已确认结构");
    const download = await downloadProjectStructureFile(project, structure);
    const safeCode = project.code.replace(/[^A-Za-z0-9_-]/g, "_");
    const inputFile = storeGeneratedFile(db, {
      projectId: project.id,
      category: "pocket_input",
      originalName: `${safeCode}_${tool}_input${download.ext}`,
      buffer: download.buffer,
      mimeType: download.ext === ".cif" ? "chemical/x-cif" : "chemical/x-pdb",
      userId: session.user.id,
    });
    const id = randomId("pockjob_");
    const now = nowIso();
    db.prepare(
      `INSERT INTO pocket_prediction_jobs
        (id, project_id, tool, status, notes, input_file_id, created_by, created_at, updated_at)
       VALUES (?, ?, ?, 'prepared', ?, ?, ?, ?, ?)`,
    ).run(id, project.id, tool, notes, inputFile.id, session.user.id, now, now);
    audit(db, req, session.user, "pocket.job_prepare", project.id, {
      jobId: id,
      tool,
      structureId: project.structure_id,
      inputFileId: inputFile.id,
    });
    sendJson(res, 201, {
      data: {
        job: mapPocketJob(pocketJobRow(db, project.id, id)),
        jobs: listPocketJobs(db, project.id),
        inputFile,
      },
    });
    return;
  }

  const pocketUploadMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/pocket-prediction\/jobs\/([^/]+)\/upload$/,
  );
  if (pocketUploadMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(pocketUploadMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const jobId = decodeURIComponent(pocketUploadMatch[2]);
    const job = db
      .prepare("SELECT * FROM pocket_prediction_jobs WHERE id = ? AND project_id = ?")
      .get(jobId, project.id);
    if (!job) throw new ApiError(404, "POCKET_JOB_NOT_FOUND", "口袋预测任务不存在");
    const originalName = String(url.searchParams.get("filename") || "pocket_output.zip").trim();
    if (!originalName || originalName.length > 240) {
      throw new ApiError(400, "INVALID_FILENAME", "输出文件名无效");
    }
    const mimeType = String(
      req.headers["content-type"] || "application/octet-stream",
    ).slice(0, 120);
    const stored = await streamRequestToDisk(req, originalName);
    let outputFile;
    let parsed;
    try {
      const buffer = fs.readFileSync(stored.finalPath);
      parsed = parsePocketOutput(job.tool, buffer, originalName);
      outputFile = registerStreamedFile(db, {
        stored,
        projectId: project.id,
        category: "pocket_output",
        originalName,
        mimeType,
        userId: session.user.id,
      });
    } catch (error) {
      if (!(error instanceof PocketParseError) && !(error instanceof ApiError)) throw error;
      try {
        const buffer = fs.readFileSync(stored.finalPath);
        outputFile = registerStreamedFile(db, {
          stored,
          projectId: project.id,
          category: "pocket_output",
          originalName,
          mimeType,
          userId: session.user.id,
        });
        const now = nowIso();
        db.prepare(
          `UPDATE pocket_prediction_jobs
           SET status = 'rejected', output_file_id = ?, output_sha256 = ?,
               error_message = ?, parsed_json = ?, updated_at = ?
           WHERE id = ?`,
        ).run(
          outputFile.id,
          stored.sha256,
          error.message,
          JSON.stringify({ error: { code: error.code || "PC_PARSE_ERROR", message: error.message, details: error.details || null } }),
          now,
          jobId,
        );
        audit(db, req, session.user, "pocket.prediction_rejected", project.id, {
          jobId,
          tool: job.tool,
          originalName,
          sha256: stored.sha256,
          code: error.code || "PC_PARSE_ERROR",
          message: error.message,
        });
        throw new ApiError(422, error.code || "PC_PARSE_ERROR", error.message, {
          ...(error.details || {}),
          jobId,
          status: "rejected",
        });
      } catch (inner) {
        throw inner;
      }
    }
    const now = nowIso();
    transaction(db, () => {
      db.prepare(
        `UPDATE pocket_prediction_jobs
         SET status = 'validated', output_file_id = ?, output_sha256 = ?,
             pocket_count = ?, error_message = NULL, parsed_json = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        outputFile.id,
        stored.sha256,
        parsed.pocketCount,
        JSON.stringify({
          tool: parsed.tool,
          files: parsed.files,
          pocketCount: parsed.pocketCount,
          validatedAt: now,
        }),
        now,
        jobId,
      );
      db.prepare("DELETE FROM pocket_predictions WHERE job_id = ?").run(jobId);
      const insert = db.prepare(
        `INSERT INTO pocket_predictions
          (id, job_id, project_id, rank, label, score, probability, druggability, volume,
           center_x, center_y, center_z, residues, raw_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      parsed.pockets.forEach((pocket) => {
        insert.run(
          randomId("pocket_"),
          jobId,
          project.id,
          pocket.rank,
          pocket.label,
          pocket.score,
          pocket.probability,
          pocket.druggability,
          pocket.volume,
          pocket.center.x,
          pocket.center.y,
          pocket.center.z,
          (pocket.residues || []).join(", "),
          JSON.stringify(pocket.raw || {}),
          now,
        );
      });
      db.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").run(now, project.id);
    });
    audit(db, req, session.user, "pocket.prediction_import", project.id, {
      jobId,
      tool: job.tool,
      originalName,
      sha256: stored.sha256,
      pocketCount: parsed.pocketCount,
    });
    sendJson(res, 201, {
      data: {
        job: mapPocketJob(pocketJobRow(db, project.id, jobId)),
        predictions: listPocketPredictions(db, jobId),
      },
    });
    return;
  }

  const pocketPredictionsMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/pocket-prediction\/jobs\/([^/]+)\/pockets$/,
  );
  if (pocketPredictionsMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(pocketPredictionsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const jobId = decodeURIComponent(pocketPredictionsMatch[2]);
    const job = pocketJobRow(db, project.id, jobId);
    if (!job) throw new ApiError(404, "POCKET_JOB_NOT_FOUND", "口袋预测任务不存在");
    sendJson(res, 200, {
      data: {
        job: mapPocketJob(job),
        predictions: listPocketPredictions(db, jobId),
      },
    });
    return;
  }

  const pocketPredictedConfirmMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/pocket-prediction\/pockets\/([^/]+)\/confirm$/,
  );
  if (pocketPredictedConfirmMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(pocketPredictedConfirmMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const predictionId = decodeURIComponent(pocketPredictedConfirmMatch[2]);
    const prediction = db
      .prepare(
        `SELECT p.*, j.tool, j.output_sha256, j.status AS job_status, j.input_file_id
         FROM pocket_predictions p
         JOIN pocket_prediction_jobs j ON j.id = p.job_id
         WHERE p.id = ? AND p.project_id = ?`,
      )
      .get(predictionId, project.id);
    if (!prediction) throw new ApiError(404, "POCKET_NOT_FOUND", "预测口袋不存在");
    if (prediction.job_status !== "validated") {
      throw new ApiError(409, "POCKET_JOB_NOT_VALIDATED", "只有校验通过的口袋预测结果可以确认");
    }
    if (!project.structure_id) {
      throw new ApiError(409, "STRUCTURE_NOT_CONFIRMED", "请先确认蛋白质结构");
    }
    if (project.pocket_confirmed_at) {
      const downstreamJobs = db
        .prepare("SELECT COUNT(*) AS count FROM manual_screening_jobs WHERE project_id = ?")
        .get(project.id).count;
      if (downstreamJobs > 0) {
        throw new ApiError(
          409,
          "DOWNSTREAM_RECORDS_EXIST",
          "该项目已有 DrugCLIP 人工任务，不能直接改写口袋记录；请新建项目",
        );
      }
    }
    const now = nowIso();
    const labelMap = { fpocket: "fpocket", p2rank: "P2Rank" };
    const label = `${labelMap[prediction.tool] || prediction.tool} 预测 · ${prediction.label}`;
    const residues = prediction.residues || "";
    const centerText =
      prediction.center_x !== null
        ? `；中心 (${prediction.center_x}, ${prediction.center_y}, ${prediction.center_z})`
        : "";
    const note = `来源：${labelMap[prediction.tool] || prediction.tool} 半自动预测结果；排名 #${prediction.rank}${prediction.score !== null ? `；score ${prediction.score}` : ""}${centerText}；输出 SHA-256 ${prediction.output_sha256?.slice(0, 16) || ""}…。研究人员已人工确认。`;
    transaction(db, () => {
      db.prepare("UPDATE pocket_predictions SET selected = 0, selected_by = NULL, selected_at = NULL WHERE project_id = ?").run(project.id);
      db.prepare(
        "UPDATE pocket_predictions SET selected = 1, selected_by = ?, selected_at = ? WHERE id = ?",
      ).run(session.user.id, now, predictionId);
      db.prepare(
        `UPDATE projects
         SET pocket_label = ?, pocket_residues = ?, pocket_note = ?, pocket_source = ?,
             pocket_confirmed_by = ?, pocket_confirmed_at = ?, updated_at = ?
         WHERE id = ?`,
      ).run(label, residues, note, prediction.tool, session.user.id, now, now, project.id);
    });
    audit(db, req, session.user, "pocket.prediction_confirm", project.id, {
      predictionId,
      jobId: prediction.job_id,
      tool: prediction.tool,
      rank: prediction.rank,
      label,
    });
    sendJson(res, 200, {
      data: {
        project: mapProject(projectRow(db, project.id)),
        pocket: mapPocketPrediction({ ...prediction, selected: 1 }),
      },
    });
    return;
  }

  const gromacsJobsMatch = pathname.match(/^\/api\/projects\/([^/]+)\/gromacs\/jobs$/);
  if (gromacsJobsMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(gromacsJobsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    sendJson(res, 200, { data: { jobs: listGromacsJobs(db, project.id) } });
    return;
  }

  if (gromacsJobsMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(gromacsJobsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    if (!project.structure_id) {
      throw new ApiError(409, "STRUCTURE_NOT_CONFIRMED", "请先确认真实蛋白质结构");
    }
    const body = await readJsonBody(req);
    const candidateId = String(body.candidateId || "").trim();
    const jobName = String(body.jobName || "").trim();
    const notes = String(body.notes || "").trim();
    if (!candidateId) throw new ApiError(400, "CANDIDATE_REQUIRED", "请选择进入 GROMACS 的已选候选");
    if (jobName.length < 2 || jobName.length > 160) {
      throw new ApiError(400, "INVALID_JOB_NAME", "GROMACS 任务名称需为 2–160 个字符");
    }
    if (notes.length > 3000) {
      throw new ApiError(400, "NOTES_TOO_LONG", "备注不能超过 3000 个字符");
    }
    const candidate = db
      .prepare(
        `SELECT c.* FROM project_hits h
         JOIN manual_screening_candidates c ON c.id = h.candidate_id
         WHERE h.project_id = ? AND h.candidate_id = ?`,
      )
      .get(project.id, candidateId);
    if (!candidate) {
      throw new ApiError(409, "HIT_NOT_CONFIRMED", "只能为已确认的苗头化合物准备 GROMACS 任务");
    }
    const structure = db
      .prepare("SELECT * FROM structures WHERE project_id = ? AND structure_id = ?")
      .get(project.id, project.structure_id);
    if (!structure) throw new ApiError(404, "STRUCTURE_NOT_FOUND", "找不到已确认结构");
    const download = await downloadProjectStructureFile(project, structure);
    const jobId = randomId("gmx_");
    const jobSlug = jobId.slice(-8);
    const built = buildGromacsPackage({
      project,
      structure,
      structureDownload: download,
      candidate,
      jobName,
      notes,
    });
    const safeCode = project.code.replace(/[^A-Za-z0-9_-]/g, "_");
    const packageFile = storeGeneratedFile(db, {
      projectId: project.id,
      category: "gromacs_input",
      originalName: `${safeCode}_gromacs_${jobSlug}_package.zip`,
      buffer: built.buffer,
      mimeType: "application/zip",
      userId: session.user.id,
    });
    const now = nowIso();
    db.prepare(
      `INSERT INTO gromacs_jobs
        (id, project_id, candidate_id, candidate_snapshot_json, job_name, status,
         template_version, notes, package_file_id, package_sha256, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'prepared', ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      jobId,
      project.id,
      candidate.id,
      JSON.stringify(built.candidateSnapshot),
      jobName,
      GROMACS_TEMPLATE_VERSION,
      notes,
      packageFile.id,
      packageFile.sha256,
      session.user.id,
      now,
      now,
    );
    audit(db, req, session.user, "gromacs.package_prepare", project.id, {
      jobId,
      candidateId: candidate.id,
      externalCompoundId: candidate.external_compound_id,
      templateVersion: GROMACS_TEMPLATE_VERSION,
      packageFileId: packageFile.id,
      packageSha256: packageFile.sha256,
    });
    sendJson(res, 201, {
      data: {
        job: mapGromacsJob(gromacsJobRow(db, project.id, jobId)),
        jobs: listGromacsJobs(db, project.id),
        packageFile,
      },
    });
    return;
  }

  const gromacsUploadMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/gromacs\/jobs\/([^/]+)\/result$/,
  );
  if (gromacsUploadMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(gromacsUploadMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const jobId = decodeURIComponent(gromacsUploadMatch[2]);
    const job = db
      .prepare("SELECT * FROM gromacs_jobs WHERE id = ? AND project_id = ?")
      .get(jobId, project.id);
    if (!job) throw new ApiError(404, "GROMACS_JOB_NOT_FOUND", "GROMACS 任务不存在");
    const originalName = String(url.searchParams.get("filename") || "gromacs_results.tar.gz").trim();
    if (!originalName || originalName.length > 240) {
      throw new ApiError(400, "INVALID_FILENAME", "结果文件名无效");
    }
    const mimeType = String(
      req.headers["content-type"] || "application/octet-stream",
    ).slice(0, 120);
    const stored = await streamRequestToDisk(req, originalName);
    let summary;
    try {
      const buffer = fs.readFileSync(stored.finalPath);
      summary = parseGromacsArchive(buffer, originalName);
    } catch (error) {
      if (!(error instanceof GromacsParseError)) throw error;
      const rejectedFile = registerStreamedFile(db, {
        stored,
        projectId: project.id,
        category: "gromacs_result",
        originalName,
        mimeType,
        userId: session.user.id,
      });
      const now = nowIso();
      db.prepare(
        `UPDATE gromacs_jobs
         SET status = 'rejected', result_file_id = ?, result_sha256 = ?,
             error_message = ?, summary_json = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        rejectedFile.id,
        stored.sha256,
        error.message,
        JSON.stringify({
          error: { code: error.code, message: error.message, details: error.details || null },
          uploadedAt: now,
        }),
        now,
        jobId,
      );
      audit(db, req, session.user, "gromacs.result_rejected", project.id, {
        jobId,
        originalName,
        sha256: stored.sha256,
        code: error.code,
        message: error.message,
      });
      throw new ApiError(422, error.code, error.message, {
        ...(error.details || {}),
        jobId,
        status: "rejected",
      });
    }
    const resultFile = registerStreamedFile(db, {
      stored,
      projectId: project.id,
      category: "gromacs_result",
      originalName,
      mimeType,
      userId: session.user.id,
    });
    const now = nowIso();
    const completeSummary = {
      ...summary,
      archiveName: originalName,
      sha256: stored.sha256,
      validatedAt: now,
      validatedBy: { id: session.user.id, displayName: session.user.displayName },
    };
    db.prepare(
      `UPDATE gromacs_jobs
       SET status = 'validated', result_file_id = ?, result_sha256 = ?,
           tool_version = ?, summary_json = ?, error_message = NULL, updated_at = ?
       WHERE id = ?`,
    ).run(
      resultFile.id,
      stored.sha256,
      summary.toolVersion,
      JSON.stringify(completeSummary),
      now,
      jobId,
    );
    db.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").run(now, project.id);
    audit(db, req, session.user, "gromacs.result_import", project.id, {
      jobId,
      originalName,
      sha256: stored.sha256,
      toolVersion: summary.toolVersion,
      recognizedFiles: summary.recognizedFiles.length,
      completed: summary.completed,
    });
    sendJson(res, 201, {
      data: { job: mapGromacsJob(gromacsJobRow(db, project.id, jobId)) },
    });
    return;
  }

  const admetJobsMatch = pathname.match(/^\/api\/projects\/([^/]+)\/admet\/jobs$/);
  if (admetJobsMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(admetJobsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    sendJson(res, 200, { data: { jobs: listAdmetJobs(db, project.id) } });
    return;
  }

  if (admetJobsMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(admetJobsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const body = await readJsonBody(req);
    const jobName = String(body.jobName || "").trim();
    const notes = String(body.notes || "").trim();
    if (jobName.length < 2 || jobName.length > 160) {
      throw new ApiError(400, "INVALID_JOB_NAME", "ADMET 任务名称需为 2–160 个字符");
    }
    if (notes.length > 3000) throw new ApiError(400, "NOTES_TOO_LONG", "备注不能超过 3000 个字符");
    const selected = db
      .prepare(
        `SELECT c.* FROM project_hits h
         JOIN manual_screening_candidates c ON c.id = h.candidate_id
         WHERE h.project_id = ?
         ORDER BY h.ranking ASC`,
      )
      .all(project.id);
    if (!selected.length) {
      throw new ApiError(409, "NO_CONFIRMED_HITS", "请先完成 HADDOCK 结果回传并确认至少 1 个苗头化合物");
    }
    const escapeCsv = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
      "compound_id,external_compound_id,name,library_name,smiles,drugclip_score",
      ...selected.map((item) =>
        [
          escapeCsv(item.id),
          escapeCsv(item.external_compound_id),
          escapeCsv(item.name || ""),
          escapeCsv(item.library_name || ""),
          escapeCsv(item.smiles),
          item.score ?? "",
        ].join(","),
      ),
    ].join("\n");
    const safeCode = project.code.replace(/[^A-Za-z0-9_-]/g, "_");
    const inputFile = storeGeneratedFile(db, {
      projectId: project.id,
      category: "admet_input",
      originalName: `${safeCode}_admetlab3_input.csv`,
      buffer: Buffer.from(`\uFEFF${csv}\n`, "utf8"),
      mimeType: "text/csv; charset=utf-8",
      userId: session.user.id,
    });
    const id = randomId("admetjob_");
    const now = nowIso();
    const candidateIds = selected.map((item) => item.id);
    db.prepare(
      `INSERT INTO admet_jobs
        (id, project_id, job_name, status, notes, input_file_id, parsed_json,
         created_by, created_at, updated_at)
       VALUES (?, ?, ?, 'prepared', ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      project.id,
      jobName,
      notes,
      inputFile.id,
      JSON.stringify({ candidateIds, candidateCount: candidateIds.length }),
      session.user.id,
      now,
      now,
    );
    audit(db, req, session.user, "admet.job_prepare", project.id, {
      jobId: id,
      inputFileId: inputFile.id,
      candidateCount: candidateIds.length,
    });
    sendJson(res, 201, {
      data: {
        job: mapAdmetJob(admetJobRow(db, project.id, id)),
        jobs: listAdmetJobs(db, project.id),
        inputFile,
      },
    });
    return;
  }

  const admetUploadMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/admet\/jobs\/([^/]+)\/result$/,
  );
  if (admetUploadMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(admetUploadMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const jobId = decodeURIComponent(admetUploadMatch[2]);
    const job = db
      .prepare("SELECT * FROM admet_jobs WHERE id = ? AND project_id = ?")
      .get(jobId, project.id);
    if (!job) throw new ApiError(404, "ADMET_JOB_NOT_FOUND", "ADMET 任务不存在");
    const originalName = String(url.searchParams.get("filename") || "admetlab3_results.csv").trim();
    if (!originalName || originalName.length > 240) throw new ApiError(400, "INVALID_FILENAME", "结果文件名无效");
    const metadata = parseJson(job.parsed_json, {});
    const candidateIds = Array.isArray(metadata.candidateIds) ? metadata.candidateIds : [];
    const candidates = candidateIds.length
      ? db
          .prepare(
            `SELECT * FROM manual_screening_candidates
             WHERE project_id = ? AND id IN (${candidateIds.map(() => "?").join(",")})`,
          )
          .all(project.id, ...candidateIds)
      : [];
    const candidateModels = candidates.map((item) => ({
      id: item.id,
      externalCompoundId: item.external_compound_id,
      smiles: item.smiles,
    }));
    const stored = await streamRequestToDisk(req, originalName);
    const mimeType = String(req.headers["content-type"] || "application/octet-stream").slice(0, 120);
    let parsed;
    try {
      parsed = parseAdmetResult(fs.readFileSync(stored.finalPath), originalName, candidateModels);
    } catch (error) {
      if (!(error instanceof ModuleParseError)) throw error;
      const rejectedFile = registerStreamedFile(db, {
        stored,
        projectId: project.id,
        category: "admet_result",
        originalName,
        mimeType,
        userId: session.user.id,
      });
      const now = nowIso();
      db.prepare(
        `UPDATE admet_jobs
         SET status = 'rejected', result_file_id = ?, result_sha256 = ?, error_message = ?,
             parsed_json = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        rejectedFile.id,
        stored.sha256,
        error.message,
        JSON.stringify({
          ...metadata,
          lastRejectedUpload: { at: now, originalName, code: error.code, message: error.message, details: error.details || null },
        }),
        now,
        jobId,
      );
      audit(db, req, session.user, "admet.result_rejected", project.id, {
        jobId,
        originalName,
        sha256: stored.sha256,
        code: error.code,
        message: error.message,
      });
      throw new ApiError(422, error.code, error.message, {
        ...(error.details || {}),
        jobId,
        status: "rejected",
      });
    }
    const resultFile = registerStreamedFile(db, {
      stored,
      projectId: project.id,
      category: "admet_result",
      originalName,
      mimeType,
      userId: session.user.id,
    });
    const now = nowIso();
    const validation = {
      format: parsed.format,
      headers: parsed.headers,
      metricHeaders: parsed.metricHeaders,
      rowCount: parsed.rowCount,
      matchedCount: parsed.matchedCount,
      unmatchedCount: parsed.unmatchedCount,
      warnings: parsed.warnings,
      sha256: stored.sha256,
      validatedAt: now,
    };
    transaction(db, () => {
      db.prepare(
        `UPDATE admet_jobs
         SET status = 'validated', result_file_id = ?, result_sha256 = ?, row_count = ?,
             matched_count = ?, error_message = NULL, parsed_json = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        resultFile.id,
        stored.sha256,
        parsed.rowCount,
        parsed.matchedCount,
        JSON.stringify({ candidateIds, candidateCount: candidateIds.length, validation }),
        now,
        jobId,
      );
      db.prepare("DELETE FROM admet_results WHERE job_id = ?").run(jobId);
      const insert = db.prepare(
        `INSERT INTO admet_results
          (id, job_id, project_id, candidate_id, compound_key, smiles, matched,
           endpoints_json, raw_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      parsed.rows.forEach((row) => {
        insert.run(
          randomId("admetrow_"),
          jobId,
          project.id,
          row.candidateId,
          row.compoundKey,
          row.smiles,
          row.matched ? 1 : 0,
          JSON.stringify(row.data),
          JSON.stringify(row.raw),
          now,
        );
      });
      db.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").run(now, project.id);
    });
    audit(db, req, session.user, "admet.result_import", project.id, {
      jobId,
      originalName,
      sha256: stored.sha256,
      rowCount: parsed.rowCount,
      matchedCount: parsed.matchedCount,
    });
    sendJson(res, 201, {
      data: {
        job: mapAdmetJob(admetJobRow(db, project.id, jobId)),
        results: listAdmetResults(db, jobId),
        metricHeaders: parsed.metricHeaders,
      },
    });
    return;
  }

  const admetResultsMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/admet\/jobs\/([^/]+)\/results$/,
  );
  if (admetResultsMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(admetResultsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const jobId = decodeURIComponent(admetResultsMatch[2]);
    const job = admetJobRow(db, project.id, jobId);
    if (!job) throw new ApiError(404, "ADMET_JOB_NOT_FOUND", "ADMET 任务不存在");
    sendJson(res, 200, {
      data: {
        job: mapAdmetJob(job),
        results: listAdmetResults(db, jobId),
        metricHeaders:
          parseJson(job.parsed_json, {})?.validation?.metricHeaders || [],
      },
    });
    return;
  }

  const hdockJobsMatch = pathname.match(/^\/api\/projects\/([^/]+)\/hdock\/jobs$/);
  if (hdockJobsMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(hdockJobsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    sendJson(res, 200, { data: { jobs: listHdockJobs(db, project.id) } });
    return;
  }

  if (hdockJobsMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(hdockJobsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const body = await readJsonBody(req);
    const jobName = String(body.jobName || "").trim();
    const dockingMode = String(body.dockingMode || "protein-protein");
    const componentAName = String(body.componentAName || "").trim();
    const componentBName = String(body.componentBName || "").trim();
    const externalJobId = String(body.externalJobId || "").trim();
    const notes = String(body.notes || "").trim();
    if (jobName.length < 2 || jobName.length > 160) throw new ApiError(400, "INVALID_JOB_NAME", "任务名称需为 2–160 个字符");
    if (!["protein-protein", "protein-dna", "protein-rna"].includes(dockingMode)) throw new ApiError(400, "INVALID_DOCKING_MODE", "HDOCK 类型无效");
    if (!componentAName || !componentBName) throw new ApiError(400, "COMPONENT_NAMES_REQUIRED", "请填写两个大分子组分名称");
    if (notes.length > 3000) throw new ApiError(400, "NOTES_TOO_LONG", "备注不能超过 3000 个字符");
    const id = randomId("hdock_");
    const now = nowIso();
    const status = externalJobId ? "submitted" : "prepared";
    db.prepare(
      `INSERT INTO hdock_jobs
        (id, project_id, job_name, docking_mode, component_a_name, component_b_name,
         external_job_id, status, notes, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, project.id, jobName, dockingMode, componentAName, componentBName, externalJobId || null, status, notes, session.user.id, now, now);
    audit(db, req, session.user, "hdock.job_create", project.id, { jobId: id, jobName, dockingMode, externalJobId });
    sendJson(res, 201, { data: { job: mapHdockJob(hdockJobRow(db, project.id, id)), jobs: listHdockJobs(db, project.id) } });
    return;
  }

  const hdockInputMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/hdock\/jobs\/([^/]+)\/input$/,
  );
  if (hdockInputMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(hdockInputMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const jobId = decodeURIComponent(hdockInputMatch[2]);
    const job = db.prepare("SELECT * FROM hdock_jobs WHERE id = ? AND project_id = ?").get(jobId, project.id);
    if (!job) throw new ApiError(404, "HDOCK_JOB_NOT_FOUND", "HDOCK 任务不存在");
    const slot = String(url.searchParams.get("slot") || "").toLowerCase();
    if (!["a", "b"].includes(slot)) throw new ApiError(400, "INVALID_COMPONENT_SLOT", "组分槽位必须是 a 或 b");
    const originalName = String(url.searchParams.get("filename") || `component_${slot}.pdb`).trim();
    const stored = await streamRequestToDisk(req, originalName);
    const file = registerStreamedFile(db, {
      stored,
      projectId: project.id,
      category: "hdock_input",
      originalName,
      mimeType: String(req.headers["content-type"] || "application/octet-stream").slice(0, 120),
      userId: session.user.id,
    });
    const now = nowIso();
    db.prepare(`UPDATE hdock_jobs SET input_${slot}_file_id = ?, updated_at = ? WHERE id = ?`).run(file.id, now, jobId);
    audit(db, req, session.user, "hdock.input_upload", project.id, { jobId, slot, originalName, sha256: stored.sha256 });
    sendJson(res, 200, { data: { job: mapHdockJob(hdockJobRow(db, project.id, jobId)), file } });
    return;
  }

  const hdockResultMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/hdock\/jobs\/([^/]+)\/result$/,
  );
  if (hdockResultMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(hdockResultMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const jobId = decodeURIComponent(hdockResultMatch[2]);
    const job = db.prepare("SELECT * FROM hdock_jobs WHERE id = ? AND project_id = ?").get(jobId, project.id);
    if (!job) throw new ApiError(404, "HDOCK_JOB_NOT_FOUND", "HDOCK 任务不存在");
    const originalName = String(url.searchParams.get("filename") || "hdock_results.zip").trim();
    const stored = await streamRequestToDisk(req, originalName);
    const mimeType = String(req.headers["content-type"] || "application/octet-stream").slice(0, 120);
    let parsed;
    try {
      parsed = parseHdockResult(fs.readFileSync(stored.finalPath), originalName);
    } catch (error) {
      if (!(error instanceof ModuleParseError)) throw error;
      const rejectedFile = registerStreamedFile(db, {
        stored,
        projectId: project.id,
        category: "hdock_result",
        originalName,
        mimeType,
        userId: session.user.id,
      });
      const now = nowIso();
      db.prepare(
        `UPDATE hdock_jobs SET status = 'rejected', result_file_id = ?, result_sha256 = ?,
           error_message = ?, parsed_json = ?, updated_at = ? WHERE id = ?`,
      ).run(rejectedFile.id, stored.sha256, error.message, JSON.stringify({ error: { code: error.code, message: error.message, details: error.details || null } }), now, jobId);
      audit(db, req, session.user, "hdock.result_rejected", project.id, { jobId, originalName, sha256: stored.sha256, code: error.code, message: error.message });
      throw new ApiError(422, error.code, error.message, { ...(error.details || {}), jobId, status: "rejected" });
    }
    const resultFile = registerStreamedFile(db, {
      stored,
      projectId: project.id,
      category: "hdock_result",
      originalName,
      mimeType,
      userId: session.user.id,
    });
    const now = nowIso();
    const summary = { ...parsed, sha256: stored.sha256, originalName, validatedAt: now };
    db.prepare(
      `UPDATE hdock_jobs SET status = 'validated', result_file_id = ?, result_sha256 = ?,
         top_score = ?, model_count = ?, error_message = NULL, parsed_json = ?, updated_at = ?
       WHERE id = ?`,
    ).run(resultFile.id, stored.sha256, parsed.topScore, parsed.modelCount, JSON.stringify(summary), now, jobId);
    db.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").run(now, project.id);
    audit(db, req, session.user, "hdock.result_import", project.id, { jobId, originalName, sha256: stored.sha256, modelCount: parsed.modelCount, topScore: parsed.topScore });
    sendJson(res, 201, { data: { job: mapHdockJob(hdockJobRow(db, project.id, jobId)) } });
    return;
  }

  const haddockJobsMatch = pathname.match(/^\/api\/projects\/([^/]+)\/haddock\/jobs$/);
  if (haddockJobsMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(haddockJobsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    sendJson(res, 200, { data: { jobs: listHaddockJobs(db, project.id) } });
    return;
  }

  if (haddockJobsMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(haddockJobsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    if (!project.structure_id) throw new ApiError(409, "STRUCTURE_NOT_CONFIRMED", "请先确认真实蛋白质结构");
    const body = await readJsonBody(req);
    const candidateId = String(body.candidateId || "").trim();
    const jobName = String(body.jobName || "").trim();
    const externalJobId = String(body.externalJobId || "").trim();
    const haddockVersion = String(body.haddockVersion || "").trim();
    const notes = String(body.notes || "").trim();
    if (!candidateId) throw new ApiError(400, "CANDIDATE_REQUIRED", "请选择已选候选");
    if (jobName.length < 2 || jobName.length > 160) throw new ApiError(400, "INVALID_JOB_NAME", "任务名称需为 2–160 个字符");
    if (!haddockVersion) throw new ApiError(400, "HADDOCK_VERSION_REQUIRED", "请填写 HADDOCK 版本或“待确认”");
    const candidate = db.prepare(
      `SELECT * FROM manual_screening_candidates
       WHERE id = ? AND project_id = ? AND selected = 1 AND is_valid = 1`,
    ).get(candidateId, project.id);
    if (!candidate) throw new ApiError(409, "CANDIDATE_NOT_SELECTED", "只能为已选入后续流程的有效候选准备 HADDOCK 任务");
    const structure = db.prepare("SELECT * FROM structures WHERE project_id = ? AND structure_id = ?").get(project.id, project.structure_id);
    if (!structure) throw new ApiError(404, "STRUCTURE_NOT_FOUND", "找不到已确认结构");
    const download = await downloadProjectStructureFile(project, structure);
    const id = randomId("haddock_");
    const slug = id.slice(-8);
    const built = buildHaddockPackage({ project, structure, structureDownload: download, candidate, jobName, externalJobId, haddockVersion, notes });
    const safeCode = project.code.replace(/[^A-Za-z0-9_-]/g, "_");
    const packageFile = storeGeneratedFile(db, {
      projectId: project.id,
      category: "haddock_input",
      originalName: `${safeCode}_haddock_${slug}_package.zip`,
      buffer: built.buffer,
      mimeType: "application/zip",
      userId: session.user.id,
    });
    const now = nowIso();
    db.prepare(
      `INSERT INTO haddock_jobs
        (id, project_id, candidate_id, candidate_snapshot_json, job_name, external_job_id,
         haddock_version, status, notes, input_package_file_id, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      project.id,
      candidate.id,
      JSON.stringify(built.candidateSnapshot),
      jobName,
      externalJobId || null,
      haddockVersion,
      externalJobId ? "submitted" : "prepared",
      notes,
      packageFile.id,
      session.user.id,
      now,
      now,
    );
    audit(db, req, session.user, "haddock.package_prepare", project.id, { jobId: id, candidateId: candidate.id, externalJobId, haddockVersion, packageFileId: packageFile.id, packageSha256: packageFile.sha256 });
    sendJson(res, 201, { data: { job: mapHaddockJob(haddockJobRow(db, project.id, id)), jobs: listHaddockJobs(db, project.id), packageFile } });
    return;
  }

  const haddockResultMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/haddock\/jobs\/([^/]+)\/result$/,
  );
  if (haddockResultMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(haddockResultMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const jobId = decodeURIComponent(haddockResultMatch[2]);
    const job = db.prepare("SELECT * FROM haddock_jobs WHERE id = ? AND project_id = ?").get(jobId, project.id);
    if (!job) throw new ApiError(404, "HADDOCK_JOB_NOT_FOUND", "HADDOCK 任务不存在");
    const originalName = String(url.searchParams.get("filename") || "haddock_results.zip").trim();
    const stored = await streamRequestToDisk(req, originalName);
    const mimeType = String(req.headers["content-type"] || "application/octet-stream").slice(0, 120);
    let parsed;
    try {
      parsed = parseHaddockResult(fs.readFileSync(stored.finalPath), originalName);
    } catch (error) {
      if (!(error instanceof ModuleParseError)) throw error;
      const rejectedFile = registerStreamedFile(db, {
        stored,
        projectId: project.id,
        category: "haddock_result",
        originalName,
        mimeType,
        userId: session.user.id,
      });
      const now = nowIso();
      db.prepare(
        `UPDATE haddock_jobs SET status = 'rejected', result_file_id = ?, result_sha256 = ?,
           error_message = ?, summary_json = ?, updated_at = ? WHERE id = ?`,
      ).run(rejectedFile.id, stored.sha256, error.message, JSON.stringify({ error: { code: error.code, message: error.message, details: error.details || null } }), now, jobId);
      audit(db, req, session.user, "haddock.result_rejected", project.id, { jobId, originalName, sha256: stored.sha256, code: error.code, message: error.message });
      throw new ApiError(422, error.code, error.message, { ...(error.details || {}), jobId, status: "rejected" });
    }
    const resultFile = registerStreamedFile(db, {
      stored,
      projectId: project.id,
      category: "haddock_result",
      originalName,
      mimeType,
      userId: session.user.id,
    });
    const now = nowIso();
    const summary = { ...parsed, sha256: stored.sha256, originalName, validatedAt: now };
    transaction(db, () => {
      db.prepare(
        `UPDATE haddock_jobs SET status = 'validated', result_file_id = ?, result_sha256 = ?,
           model_count = ?, best_score = ?, error_message = NULL, summary_json = ?, updated_at = ?
         WHERE id = ?`,
      ).run(resultFile.id, stored.sha256, parsed.modelCount, parsed.bestScore, JSON.stringify(summary), now, jobId);
      db.prepare("DELETE FROM haddock_models WHERE job_id = ?").run(jobId);
      const insert = db.prepare(
        `INSERT INTO haddock_models
          (id, job_id, project_id, model_name, rank, score, cluster, raw_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      parsed.models.forEach((model) => {
        insert.run(randomId("haddockmodel_"), jobId, project.id, model.modelName, model.rank, model.score, model.cluster, JSON.stringify(model.raw), now);
      });
      db.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").run(now, project.id);
    });
    audit(db, req, session.user, "haddock.result_import", project.id, { jobId, originalName, sha256: stored.sha256, modelCount: parsed.modelCount, bestScore: parsed.bestScore });
    sendJson(res, 201, { data: { job: mapHaddockJob(haddockJobRow(db, project.id, jobId)), models: listHaddockModels(db, jobId) } });
    return;
  }

  const haddockModelsMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/haddock\/jobs\/([^/]+)\/models$/,
  );
  if (haddockModelsMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(haddockModelsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const jobId = decodeURIComponent(haddockModelsMatch[2]);
    const job = haddockJobRow(db, project.id, jobId);
    if (!job) throw new ApiError(404, "HADDOCK_JOB_NOT_FOUND", "HADDOCK 任务不存在");
    sendJson(res, 200, { data: { job: mapHaddockJob(job), models: listHaddockModels(db, jobId) } });
    return;
  }

  const hitsMatch = pathname.match(/^\/api\/projects\/([^/]+)\/hits$/);
  if (hitsMatch && method === "GET") {
    requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(hitsMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    sendJson(res, 200, {
      data: {
        project: mapProject(project),
        hits: listProjectHits(db, project.id),
        ranking: listHaddockRanking(db, project.id),
      },
    });
    return;
  }

  const hitsConfirmMatch = pathname.match(/^\/api\/projects\/([^/]+)\/hits\/confirm$/);
  if (hitsConfirmMatch && method === "POST") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(hitsConfirmMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const body = await readJsonBody(req);
    const candidateIds = Array.isArray(body.candidateIds)
      ? [...new Set(body.candidateIds.map(String).filter(Boolean))]
      : [];
    if (candidateIds.length < 1 || candidateIds.length > 3) {
      throw new ApiError(400, "INVALID_HIT_COUNT", "请选择 1–3 个苗头化合物");
    }
    const downstreamJobs =
      db.prepare("SELECT COUNT(*) AS count FROM gromacs_jobs WHERE project_id = ?").get(project.id).count +
      db.prepare("SELECT COUNT(*) AS count FROM admet_jobs WHERE project_id = ?").get(project.id).count;
    if (downstreamJobs > 0) {
      throw new ApiError(
        409,
        "DOWNSTREAM_RECORDS_EXIST",
        "已存在 GROMACS 或 ADMET 任务，不能更改苗头名单；如需调整请新建项目以保持证据链",
      );
    }
    const ranking = listHaddockRanking(db, project.id);
    const available = new Map(ranking.map((item) => [item.candidate.id, item]));
    const chosen = candidateIds.map((id) => available.get(id));
    if (chosen.some((item) => !item)) {
      throw new ApiError(409, "INVALID_HIT_CANDIDATE", "所选化合物不在 DrugCLIP 已选候选名单中");
    }
    if (chosen.some((item) => !item.haddock.validated)) {
      throw new ApiError(409, "HADDOCK_RESULT_REQUIRED", "只有 HADDOCK 结果已校验的候选才能确认为苗头");
    }
    chosen.sort((a, b) => Number(a.haddock.bestScore) - Number(b.haddock.bestScore));
    const now = nowIso();
    transaction(db, () => {
      db.prepare("DELETE FROM project_hits WHERE project_id = ?").run(project.id);
      const insert = db.prepare(
        `INSERT INTO project_hits
          (id, project_id, candidate_id, ranking, drugclip_score, haddock_best_score,
           haddock_model_count, haddock_cluster_count, haddock_job_id, rationale,
           confirmed_by, confirmed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      chosen.forEach((item, index) => {
        insert.run(
          randomId("hit_"),
          project.id,
          item.candidate.id,
          index + 1,
          item.candidate.score,
          item.haddock.bestScore,
          item.haddock.modelCount,
          item.haddock.clusterCount,
          item.haddock.jobId,
          "按同靶点、同口袋、同参数下最佳 HADDOCK score 排序，研究人员人工确认。",
          session.user.id,
          now,
        );
      });
      db.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").run(now, project.id);
    });
    audit(db, req, session.user, "hits.confirm", project.id, {
      candidateIds: chosen.map((item) => item.candidate.id),
      externalIds: chosen.map((item) => item.candidate.externalCompoundId),
      haddockScores: chosen.map((item) => item.haddock.bestScore),
    });
    sendJson(res, 200, {
      data: {
        project: mapProject(projectRow(db, project.id)),
        hits: listProjectHits(db, project.id),
        ranking: listHaddockRanking(db, project.id),
      },
    });
    return;
  }

  const reportMatch = pathname.match(/^\/api\/projects\/([^/]+)\/report$/);
  if (reportMatch && method === "GET") {
    const session = requireUser(db, req);
    const project = projectRow(db, decodeURIComponent(reportMatch[1]));
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "项目不存在");
    const snapshot = await syncStructures(db, req, session.user, project, { force: false });
    const refreshed = projectRow(db, project.id);
    const confirmed =
      snapshot.structures.find((item) => item.confirmed) || null;
    sendJson(res, 200, {
      data: {
        generatedAt: nowIso(),
        generatedBy: session.user,
        project: mapProject(refreshed),
        confirmedStructure: confirmed,
        structures: snapshot.structures,
        files: listFiles(db, refreshed.id),
        audit: listAudit(db, refreshed.id, 150),
        screeningJobs: listManualJobs(db, refreshed.id),
        candidates: listAllManualCandidates(db, refreshed.id),
        pocketPredictionJobs: listPocketJobs(db, refreshed.id),
        gromacsJobs: listGromacsJobs(db, refreshed.id),
        admetJobs: listAdmetJobs(db, refreshed.id),
        hdockJobs: listHdockJobs(db, refreshed.id),
        haddockJobs: listHaddockJobs(db, refreshed.id),
        hits: listProjectHits(db, refreshed.id),
        haddockRanking: listHaddockRanking(db, refreshed.id),
        integrations: getIntegrationStatuses(),
        notice:
          "本报告保存真实公开靶点、DrugCLIP 人工回传、HADDOCK 与苗头确认、GROMACS 半自动结果、ADMETlab 半自动结果，以及可选口袋工具和独立 HDOCK 路线记录。所有结果均保留来源、原始文件、哈希、操作人与明确边界。",
      },
    });
    return;
  }

  throw new ApiError(404, "API_NOT_FOUND", "接口不存在");
}

function serveStatic(req, res, url) {
  if (!["GET", "HEAD"].includes(req.method || "GET")) {
    sendError(res, new ApiError(405, "METHOD_NOT_ALLOWED", "不支持该请求方法"));
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    sendError(res, new ApiError(400, "BAD_PATH", "路径无效"));
    return;
  }
  const normalizedPath = pathname.replaceAll("\\", "/").toLowerCase();
  if (
    BLOCKED_STATIC_PREFIXES.some((prefix) => normalizedPath.startsWith(prefix)) ||
    normalizedPath.includes("/data/") ||
    normalizedPath.endsWith(".sqlite")
  ) {
    sendError(res, new ApiError(404, "NOT_FOUND", "资源不存在"));
    return;
  }
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  let filePath = path.resolve(config.SITE_DIR, relative);
  if (filePath !== config.SITE_DIR && !filePath.startsWith(config.SITE_DIR + path.sep)) {
    sendError(res, new ApiError(403, "FORBIDDEN", "禁止访问该路径"));
    return;
  }
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    if (!path.extname(filePath)) {
      filePath = path.join(config.SITE_DIR, "index.html");
    } else {
      sendError(res, new ApiError(404, "NOT_FOUND", "资源不存在"));
      return;
    }
  }
  const ext = path.extname(filePath).toLowerCase();
  const stat = fs.statSync(filePath);
  setSecurityHeaders(res);
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "Content-Length": stat.size,
    "Cache-Control": "no-store",
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

function createServer() {
  const { db, bootstrap } = initDatabase();
  const server = http.createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    } catch {
      sendError(res, new ApiError(400, "BAD_URL", "请求地址无效"));
      return;
    }
    try {
      if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
        await handleApi(req, res, url, db);
      } else {
        serveStatic(req, res, url);
      }
    } catch (error) {
      if (!res.headersSent) sendError(res, error);
      else res.destroy();
    }
  });
  server.db = db;
  server.bootstrap = bootstrap;
  return server;
}

function startServer() {
  const server = createServer();
  server.listen(config.PORT, config.HOST, () => {
    console.log(`筛研内部版已启动：http://${config.HOST}:${config.PORT}`);
    console.log(`数据目录：${config.DATA_DIR}`);
    if (config.PUBLIC_ACCESS) {
      console.log("访问模式：公开免登录（所有人打开即可使用）");
    } else if (server.bootstrap) {
      console.log(
        `首次启动已创建管理员“${server.bootstrap.username}”，初始凭据保存在：${server.bootstrap.bootstrapFile || "环境变量"}`,
      );
    }
  });
  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  createServer,
  startServer,
  ApiError,
};
