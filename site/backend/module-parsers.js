const path = require("node:path");
const { unpackArchive } = require("./archive");
const { parseDelimited, parseExportBuffer } = require("./spreadsheet");

class ModuleParseError extends Error {
  constructor(code, message, details = null) {
    super(message);
    this.name = "ModuleParseError";
    this.code = code;
    this.details = details;
  }
}

function normalizeKey(value) {
  return String(value || "")
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function findHeader(headers, aliases) {
  const map = new Map(headers.map((header) => [normalizeKey(header), header]));
  for (const alias of aliases) {
    const found = map.get(normalizeKey(alias));
    if (found) return found;
  }
  return null;
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(String(value).replaceAll(",", "").trim());
  return Number.isFinite(number) ? number : null;
}

function normalizeSmiles(value) {
  return String(value || "").trim();
}

function parseAdmetResult(buffer, filename, candidates = []) {
  let parsed;
  try {
    parsed = parseExportBuffer(buffer, filename);
  } catch (error) {
    throw new ModuleParseError(
      "ADMET_PARSE_FAILED",
      `无法读取 ADMETlab 结果文件：${error.message}`,
      { headers: error.details?.headers || [], originalCode: error.code || null },
    );
  }
  if (!parsed.rows.length) {
    throw new ModuleParseError("EMPTY_ADMET_EXPORT", "ADMETlab 结果文件中没有数据行");
  }
  const headers = [...new Set(parsed.rows.flatMap((row) => Object.keys(row || {})))];
  const smilesHeader = findHeader(headers, [
    "smiles",
    "canonicalsmiles",
    "isosmiles",
    "structure",
  ]);
  const idHeader = findHeader(headers, [
    "compound_id",
    "compoundid",
    "molecule_id",
    "moleculename",
    "molecule_name",
    "ligand_id",
    "name",
    "id",
  ]);
  if (!smilesHeader && !idHeader) {
    throw new ModuleParseError(
      "MISSING_MOLECULE_COLUMN",
      "ADMETlab 结果文件缺少 SMILES 或化合物编号列，无法与候选对应",
      { headers },
    );
  }
  const metadataKeys = new Set(
    [smilesHeader, idHeader].filter(Boolean).map((header) => normalizeKey(header)),
  );
  const metricHeaders = headers.filter((header) => !metadataKeys.has(normalizeKey(header)));
  const candidatesBySmiles = new Map(
    candidates
      .filter((item) => item.smiles)
      .map((item) => [normalizeSmiles(item.smiles), item]),
  );
  const candidatesById = new Map();
  candidates.forEach((candidate) => {
    candidatesById.set(String(candidate.id).toLowerCase(), candidate);
    candidatesById.set(String(candidate.externalCompoundId || "").toLowerCase(), candidate);
  });
  const warnings = [];
  let matchedCount = 0;
  const rows = parsed.rows.map((row, index) => {
    const compoundKey = String(
      (idHeader ? row[idHeader] : "") || `ADMET-ROW-${index + 1}`,
    ).trim();
    const smiles = normalizeSmiles(smilesHeader ? row[smilesHeader] : "");
    const candidate =
      (smiles && candidatesBySmiles.get(smiles)) ||
      candidatesById.get(compoundKey.toLowerCase()) ||
      null;
    if (candidate) matchedCount += 1;
    return {
      rowIndex: index + 1,
      candidateId: candidate?.id || null,
      candidateExternalId: candidate?.externalCompoundId || null,
      compoundKey,
      smiles,
      matched: Boolean(candidate),
      data: Object.fromEntries(metricHeaders.map((header) => [header, row[header] ?? ""])),
      raw: row,
    };
  });
  const unmatchedCount = rows.length - matchedCount;
  if (unmatchedCount) warnings.push(`${unmatchedCount} 行未能按编号或 SMILES 匹配到已选候选`);
  if (!candidates.length) warnings.push("任务创建时没有可匹配的已选候选");
  return {
    format: parsed.format,
    headers,
    metricHeaders,
    rows,
    rowCount: rows.length,
    matchedCount,
    unmatchedCount,
    warnings,
  };
}

function tableRowsFromEntries(entries) {
  const results = [];
  for (const [name, buffer] of entries) {
    if (!/\.(csv|tsv|txt|out)$/i.test(name)) continue;
    const text = buffer.toString("utf8");
    const firstLine = text.split(/\r?\n/).find((line) => line.trim()) || "";
    if (/,|\t/.test(firstLine)) {
      const rows = parseDelimited(text);
      if (rows.length) results.push({ name, rows, headers: Object.keys(rows[0]) });
    }
  }
  return results;
}

function parseHdockResult(buffer, filename) {
  let entries;
  try {
    entries = unpackArchive(buffer, filename);
  } catch (error) {
    throw new ModuleParseError("HDOCK_ARCHIVE_INVALID", `无法读取 HDOCK 结果归档：${error.message}`);
  }
  if (!entries.size) throw new ModuleParseError("HDOCK_EMPTY_ARCHIVE", "HDOCK 结果归档为空");
  const files = [...entries.keys()];
  let scores = [];
  for (const table of tableRowsFromEntries(entries)) {
    const scoreHeader = findHeader(table.headers, [
      "dockingscore",
      "dockingscore",
      "hdockscore",
      "score",
      "energy",
    ]);
    const modelHeader = findHeader(table.headers, [
      "model",
      "modelname",
      "name",
      "complex",
      "structure",
      "id",
    ]);
    const confidenceHeader = findHeader(table.headers, [
      "confidence",
      "confidencescore",
      "probability",
    ]);
    const rmsdHeader = findHeader(table.headers, ["rmsd", "lrmsd", "irmsd"]);
    if (!scoreHeader) continue;
    scores = table.rows
      .map((row, index) => {
        const score = numberOrNull(row[scoreHeader]);
        if (score === null) return null;
        return {
          rank: index + 1,
          model: String(row[modelHeader] ?? `model-${index + 1}`).trim(),
          score,
          confidence: confidenceHeader ? numberOrNull(row[confidenceHeader]) : null,
          rmsd: rmsdHeader ? numberOrNull(row[rmsdHeader]) : null,
          raw: row,
        };
      })
      .filter(Boolean);
    if (scores.length) break;
  }
  if (!scores.length) {
    for (const [name, content] of entries) {
      if (!/\.(txt|out|log)$/i.test(name)) continue;
      const lines = content.toString("utf8").split(/\r?\n/);
      const parsedLines = [];
      for (const line of lines) {
        const match = line.match(/^\s*(\S+)\s+(-?\d+(?:\.\d+)?)(?:\s+(-?\d+(?:\.\d+)?))?/);
        if (match && /score|model|complex|cluster|dock/i.test(line)) {
          parsedLines.push({
            rank: parsedLines.length + 1,
            model: match[1],
            score: Number(match[2]),
            confidence: match[3] !== undefined ? Number(match[3]) : null,
            rmsd: null,
            raw: { line: line.trim() },
          });
        }
      }
      if (parsedLines.length) {
        scores = parsedLines;
        break;
      }
    }
  }
  const pdbFiles = files.filter((name) => /\.(pdb|cif)$/i.test(name));
  if (!scores.length) {
    throw new ModuleParseError(
      "HDOCK_NO_SCORE_TABLE",
      "HDOCK 归档中未找到包含 model 与 score 的评分表（CSV/TSV/TXT/OUT）",
      { files: files.slice(0, 60), pdbCount: pdbFiles.length },
    );
  }
  return {
    scores,
    topScore: Math.min(...scores.map((item) => item.score)),
    topModel: scores.find((item) => item.score === Math.min(...scores.map((row) => row.score)))?.model,
    modelCount: scores.length,
    structureFiles: pdbFiles,
    files,
    warnings: pdbFiles.length ? [] : ["归档包含评分表，但没有发现 PDB/CIF 结构文件"],
  };
}

function parseHaddockResult(buffer, filename) {
  let entries;
  try {
    entries = unpackArchive(buffer, filename);
  } catch (error) {
    throw new ModuleParseError("HADDOCK_ARCHIVE_INVALID", `无法读取 HADDOCK 结果归档：${error.message}`);
  }
  if (!entries.size) throw new ModuleParseError("HADDOCK_EMPTY_ARCHIVE", "HADDOCK 结果归档为空");
  const files = [...entries.keys()];
  let models = [];
  for (const table of tableRowsFromEntries(entries)) {
    const scoreHeader = findHeader(table.headers, [
      "haddockscore",
      "score",
      "haddock_score",
      "totalscore",
    ]);
    const modelHeader = findHeader(table.headers, [
      "model",
      "modelname",
      "name",
      "structure",
      "pdb",
      "id",
    ]);
    const clusterHeader = findHeader(table.headers, [
      "cluster",
      "clusterid",
      "cluster_id",
      "clusterrank",
    ]);
    if (!scoreHeader) continue;
    models = table.rows
      .map((row, index) => {
        const score = numberOrNull(row[scoreHeader]);
        if (score === null) return null;
        const modelName = String(row[modelHeader] ?? `model-${index + 1}`).trim();
        const clusterMatch = modelName.match(/cluster[_-]?(\d+)/i);
        return {
          modelName,
          rank: index + 1,
          score,
          cluster: String(
            (clusterHeader ? row[clusterHeader] : "") ||
              (clusterMatch ? `cluster${clusterMatch[1]}` : ""),
          ).trim(),
          raw: row,
        };
      })
      .filter(Boolean);
    if (models.length) break;
  }
  if (!models.length) {
    for (const [name, content] of entries) {
      if (!/\.(pdb|cif|txt|out|log)$/i.test(name)) continue;
      const text = content.toString("utf8");
      const match = text.match(/HADDOCK\s+score\s*[:=]?\s*(-?\d+(?:\.\d+)?)/i);
      if (!match) continue;
      const clusterMatch = name.match(/cluster[_-]?(\d+)/i);
      models.push({
        modelName: path.basename(name),
        rank: models.length + 1,
        score: Number(match[1]),
        cluster: clusterMatch ? `cluster${clusterMatch[1]}` : "",
        raw: { file: name, scoreLine: match[0] },
      });
    }
  }
  if (!models.length) {
    throw new ModuleParseError(
      "HADDOCK_NO_SCORES",
      "HADDOCK 归档中未找到 score 表或包含 HADDOCK score 的模型/文本文件",
      { files: files.slice(0, 60) },
    );
  }
  const clusters = [...new Set(models.map((item) => item.cluster).filter(Boolean))];
  const best = models.reduce((value, item) => (!value || item.score < value.score ? item : value), null);
  return {
    models,
    modelCount: models.length,
    clusterCount: clusters.length,
    clusters,
    bestScore: best.score,
    bestModel: best.modelName,
    files,
  };
}

module.exports = {
  ModuleParseError,
  parseAdmetResult,
  parseHdockResult,
  parseHaddockResult,
};
