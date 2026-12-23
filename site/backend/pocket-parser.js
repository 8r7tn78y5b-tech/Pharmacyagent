const path = require("node:path");
const { unpackArchive } = require("./archive");
const { parseDelimited } = require("./spreadsheet");

class PocketParseError extends Error {
  constructor(code, message, details = null) {
    super(message);
    this.name = "PocketParseError";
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

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replaceAll(",", "").trim());
  return Number.isFinite(parsed) ? parsed : null;
}

function findHeader(headers, aliases) {
  const normalized = new Map(headers.map((header) => [normalizeKey(header), header]));
  for (const alias of aliases) {
    const found = normalized.get(normalizeKey(alias));
    if (found) return found;
  }
  return null;
}

function splitResidues(value) {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  const text = String(value || "").trim();
  if (!text) return [];
  return [...new Set(text.split(/[;,\s]+/).map((item) => item.trim()).filter(Boolean))];
}

function parseDelimitedPockets(entries) {
  const tables = [];
  for (const [name, buffer] of entries) {
    if (!/\.(csv|tsv|txt)$/i.test(name)) continue;
    const text = buffer.toString("utf8");
    if (!/,|\t/.test(text.split(/\r?\n/).find((line) => line.trim()) || "")) continue;
    const rows = parseDelimited(text);
    if (rows.length) tables.push({ name, rows, headers: Object.keys(rows[0]) });
  }
  const table =
    tables.find((item) => /prediction|pocket/i.test(item.name)) || tables[0] || null;
  if (!table) return [];
  const { headers, rows, name } = table;
  const mapped = {
    rank: findHeader(headers, ["rank", "pocket", "pocket_id", "pocketid", "id", "index"]),
    score: findHeader(headers, ["score", "pocket_score", "fpocket_score"]),
    probability: findHeader(headers, ["probability", "prob"]),
    druggability: findHeader(headers, ["druggability", "druggability_score", "drugscore"]),
    volume: findHeader(headers, ["volume", "real_volume", "volume_A3"]),
    centerX: findHeader(headers, ["center_x", "centerx", "x"]),
    centerY: findHeader(headers, ["center_y", "centery", "y"]),
    centerZ: findHeader(headers, ["center_z", "centerz", "z"]),
    residues: findHeader(headers, ["residue_ids", "residues", "residue", "surf_atoms", "atoms"]),
  };
  if (!mapped.score && !mapped.centerX) return [];
  return rows
    .map((row, index) => {
      const rankValue = numberOrNull(mapped.rank ? row[mapped.rank] : null);
      const score = numberOrNull(mapped.score ? row[mapped.score] : null);
      const probability = numberOrNull(mapped.probability ? row[mapped.probability] : null);
      const druggability = numberOrNull(mapped.druggability ? row[mapped.druggability] : null);
      const volume = numberOrNull(mapped.volume ? row[mapped.volume] : null);
      const center = {
        x: numberOrNull(mapped.centerX ? row[mapped.centerX] : null),
        y: numberOrNull(mapped.centerY ? row[mapped.centerY] : null),
        z: numberOrNull(mapped.centerZ ? row[mapped.centerZ] : null),
      };
      const rank = rankValue !== null ? Math.round(rankValue) : index + 1;
      return {
        rank,
        label: `口袋 #${rank}`,
        score,
        probability,
        druggability,
        volume,
        center,
        residues: splitResidues(mapped.residues ? row[mapped.residues] : ""),
        raw: row,
        sourceFile: name,
      };
    })
    .filter((item) => item.score !== null || item.center.x !== null)
    .sort((a, b) => a.rank - b.rank);
}

function parseFpocketInfo(entries) {
  const infoEntry = [...entries.entries()].find(([name]) =>
    /_info\.txt$/i.test(name),
  );
  if (!infoEntry) return parseDelimitedPockets(entries);
  const [sourceFile, buffer] = infoEntry;
  const text = buffer.toString("utf8");
  const sections = [...text.matchAll(/Pocket\s+(\d+)\s*:/gi)];
  const pockets = [];
  for (let index = 0; index < sections.length; index += 1) {
    const start = sections[index].index + sections[index][0].length;
    const end = sections[index + 1]?.index ?? text.length;
    const body = text.slice(start, end);
    const fields = {};
    for (const line of body.split(/\r?\n/)) {
      const match = line.match(/^\s*([^:]+?)\s*:\s*(.+?)\s*$/);
      if (!match) continue;
      fields[normalizeKey(match[1])] = match[2];
    }
    let center = { x: null, y: null, z: null };
    const centerEntry = Object.entries(fields).find(([key]) => key.includes("cent") && key.includes("mass"));
    if (centerEntry) {
      const numbers = centerEntry[1]
        .replace(/[()]/g, " ")
        .split(/\s+/)
        .map(Number)
        .filter((value) => Number.isFinite(value));
      if (numbers.length >= 3) center = { x: numbers[0], y: numbers[1], z: numbers[2] };
    }
    const pick = (...keys) => {
      for (const key of keys) {
        const value = fields[normalizeKey(key)];
        if (value !== undefined) return value;
      }
      return null;
    };
    const rank = Number(sections[index][1]);
    pockets.push({
      rank,
      label: `口袋 #${rank}`,
      score: numberOrNull(pick("Score", "fpocket score")),
      probability: null,
      druggability: numberOrNull(pick("Druggability Score")),
      volume: numberOrNull(pick("Real volume", "Volume")),
      center,
      residues: [],
      raw: { section: body.trim(), fields },
      sourceFile,
    });
  }
  if (pockets.length) return pockets.sort((a, b) => a.rank - b.rank);
  return parseDelimitedPockets(entries);
}

function parsePocketOutput(tool, buffer, filename) {
  if (!["fpocket", "p2rank"].includes(tool)) {
    throw new PocketParseError("INVALID_POCKET_TOOL", "口袋预测工具必须是 fpocket 或 p2rank");
  }
  let entries;
  try {
    entries = unpackArchive(buffer, filename);
  } catch (error) {
    throw new PocketParseError("INVALID_ARCHIVE", `无法读取口袋预测输出：${error.message}`);
  }
  if (!entries.size) throw new PocketParseError("EMPTY_OUTPUT", "口袋预测输出为空");
  let pockets;
  if (tool === "fpocket") {
    pockets = parseFpocketInfo(entries);
  } else {
    pockets = parseDelimitedPockets(entries);
  }
  if (!pockets.length) {
    const files = [...entries.keys()];
    throw new PocketParseError(
      "NO_POCKETS_FOUND",
      tool === "p2rank"
        ? "未在输出中找到 P2Rank predictions CSV（需包含 rank/score/center 等列）"
        : "未在输出中找到 fpocket *_info.txt 或包含口袋指标的结果表",
      { files: files.slice(0, 40), tool },
    );
  }
  return {
    tool,
    pocketCount: pockets.length,
    pockets,
    files: [...entries.keys()],
  };
}

module.exports = {
  PocketParseError,
  parsePocketOutput,
  parseFpocketInfo,
  parseDelimitedPockets,
};
