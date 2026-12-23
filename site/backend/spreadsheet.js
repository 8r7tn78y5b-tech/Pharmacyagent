const path = require("node:path");
const zlib = require("node:zlib");

class ExportParseError extends Error {
  constructor(code, message, details = null) {
    super(message);
    this.name = "ExportParseError";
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

function decodeXml(value) {
  return String(value || "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function detectDelimiter(text) {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim()) || "";
  let inQuotes = false;
  const counts = { ",": 0, "\t": 0, ";": 0 };
  for (let index = 0; index < firstLine.length; index += 1) {
    const char = firstLine[index];
    if (char === '"') {
      if (inQuotes && firstLine[index + 1] === '"') {
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && Object.hasOwn(counts, char)) {
      counts[char] += 1;
    }
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] || ",";
}

function parseDelimited(text, delimiter = detectDelimiter(text)) {
  const source = String(text || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '"') {
      if (inQuotes && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (char === delimiter && !inQuotes) {
      row.push(field);
      field = "";
      continue;
    }
    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(field);
      field = "";
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      continue;
    }
    field += char;
  }
  if (field.length || row.length) {
    row.push(field);
    if (row.some((value) => value.trim() !== "")) rows.push(row);
  }
  if (!rows.length) return [];
  const headers = rows[0].map((value, index) => value.trim() || `column_${index + 1}`);
  const uniqueHeaders = [];
  const seen = new Map();
  for (const header of headers) {
    const count = (seen.get(header) || 0) + 1;
    seen.set(header, count);
    uniqueHeaders.push(count === 1 ? header : `${header}_${count}`);
  }
  return rows.slice(1).map((values) => {
    const object = {};
    uniqueHeaders.forEach((header, index) => {
      object[header] = values[index] ?? "";
    });
    return object;
  });
}

function jsonRows(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  for (const key of ["results", "items", "rows", "data", "retrieval_result", "candidates", "ligands"]) {
    if (Array.isArray(payload[key])) return payload[key];
    if (payload[key] && typeof payload[key] === "object") {
      const nested = jsonRows(payload[key]);
      if (nested.length) return nested;
    }
  }
  return [];
}

function findEndOfCentralDirectory(buffer) {
  const minimum = Math.max(0, buffer.length - 65557);
  for (let offset = buffer.length - 22; offset >= minimum; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) return offset;
  }
  return -1;
}

function unzipEntries(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) {
    throw new ExportParseError("INVALID_ZIP", "压缩包为空或不是有效 ZIP 文件");
  }
  const eocd = findEndOfCentralDirectory(buffer);
  if (eocd < 0) throw new ExportParseError("INVALID_ZIP", "文件不是有效的 ZIP/XLSX 压缩包");
  const entryCount = buffer.readUInt16LE(eocd + 10);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  if (entryCount === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) {
    throw new ExportParseError("ZIP64_UNSUPPORTED", "暂不支持 ZIP64 格式，请解压后上传其中的 CSV/TSV/JSON 文件");
  }
  if (centralOffset + centralSize > buffer.length) {
    throw new ExportParseError("INVALID_ZIP", "压缩包中央目录越界，文件可能已损坏");
  }
  const entries = new Map();
  let offset = centralOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new ExportParseError("INVALID_ZIP", "压缩包中央目录条目损坏");
    }
    const flags = buffer.readUInt16LE(offset + 8);
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer
      .subarray(offset + 46, offset + 46 + nameLength)
      .toString("utf8")
      .replaceAll("\\", "/");
    offset += 46 + nameLength + extraLength + commentLength;
    if (!name || name.endsWith("/")) continue;
    if (flags & 0x1) {
      throw new ExportParseError("ENCRYPTED_ZIP", "不支持加密压缩包，请导出未加密的结果文件");
    }
    if (![0, 8].includes(method)) {
      throw new ExportParseError("UNSUPPORTED_ZIP_COMPRESSION", `压缩包使用了不支持的压缩方法 ${method}`);
    }
    if (uncompressedSize > 100 * 1024 * 1024) {
      throw new ExportParseError("ZIP_ENTRY_TOO_LARGE", "压缩包内单个文件超过 100 MB 限制");
    }
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new ExportParseError("INVALID_ZIP", `压缩包条目 ${name} 的本地文件头无效`);
    }
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
    let content;
    try {
      content =
        method === 0
          ? Buffer.from(compressed)
          : zlib.inflateRawSync(compressed, { maxOutputLength: 100 * 1024 * 1024 });
    } catch {
      throw new ExportParseError("ZIP_DECOMPRESS_FAILED", `无法解压压缩包条目 ${name}`);
    }
    entries.set(name, content);
  }
  return entries;
}

function columnIndex(cellReference) {
  const letters = String(cellReference || "").match(/[A-Z]+/i)?.[0]?.toUpperCase() || "";
  let value = 0;
  for (const char of letters) value = value * 26 + (char.charCodeAt(0) - 64);
  return Math.max(0, value - 1);
}

function parseXlsx(buffer) {
  const entries = unzipEntries(buffer);
  const sharedXml = entries.get("xl/sharedStrings.xml")?.toString("utf8") || "";
  const sharedStrings = [];
  for (const match of sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    const text = [...match[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)]
      .map((item) => decodeXml(item[1]))
      .join("");
    sharedStrings.push(text);
  }
  const sheetName = [...entries.keys()]
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))[0];
  if (!sheetName) throw new ExportParseError("XLSX_NO_SHEET", "Excel 文件中没有找到工作表");
  const sheetXml = entries.get(sheetName).toString("utf8");
  const rows = [];
  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const values = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attributes = cellMatch[1];
      const body = cellMatch[2] || "";
      const reference = attributes.match(/\br="([^"]+)"/)?.[1] || "";
      const type = attributes.match(/\bt="([^"]+)"/)?.[1] || "";
      const rawValue = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1] ?? "";
      let value = "";
      if (type === "s") value = sharedStrings[Number(rawValue)] ?? "";
      else if (type === "inlineStr") {
        value = [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)]
          .map((item) => decodeXml(item[1]))
          .join("");
      } else if (type === "str") value = decodeXml(rawValue);
      else if (type === "b") value = rawValue === "1" ? "TRUE" : "FALSE";
      else value = decodeXml(rawValue);
      values[columnIndex(reference)] = value;
    }
    if (values.some((value) => String(value ?? "").trim() !== "")) rows.push(values);
  }
  if (rows.length < 2) return [];
  const headers = Array.from({ length: rows[0].length }, (_, index) => String(rows[0][index] ?? "").trim() || `column_${index + 1}`);
  return rows.slice(1).map((values) => {
    const object = {};
    headers.forEach((header, index) => {
      object[header] = values[index] ?? "";
    });
    return object;
  });
}

function parseExportBuffer(buffer, filename) {
  const ext = path.extname(String(filename || "")).toLowerCase();
  if (ext === ".csv" || ext === ".tsv" || ext === ".txt") {
    return {
      format: ext.slice(1),
      sourceName: filename,
      rows: parseDelimited(buffer.toString("utf8")),
    };
  }
  if (ext === ".json") {
    let payload;
    try {
      payload = JSON.parse(buffer.toString("utf8").replace(/^\uFEFF/, ""));
    } catch {
      throw new ExportParseError("INVALID_JSON", "结果文件不是有效的 JSON");
    }
    const rows = jsonRows(payload).filter((item) => item && typeof item === "object");
    return { format: "json", sourceName: filename, rows };
  }
  if (ext === ".xlsx") {
    return { format: "xlsx", sourceName: filename, rows: parseXlsx(buffer) };
  }
  if (ext === ".zip") {
    const entries = unzipEntries(buffer);
    const supported = [...entries.entries()]
      .filter(([name]) => /\.(csv|tsv|json|xlsx|txt)$/i.test(name) && !name.startsWith("__MACOSX/"))
      .sort(([nameA], [nameB]) => {
        const score = (name) => (/result|screen|ligand|molecule|candidate|compound/i.test(name) ? 0 : 1);
        return score(nameA) - score(nameB) || nameA.localeCompare(nameB);
      });
    if (!supported.length) {
      throw new ExportParseError("ZIP_NO_SUPPORTED_FILE", "压缩包内没有 CSV、TSV、JSON 或 XLSX 结果文件");
    }
    const [entryName, entryBuffer] = supported[0];
    const parsed = parseExportBuffer(entryBuffer, entryName);
    return { ...parsed, sourceName: filename, archiveEntry: entryName };
  }
  throw new ExportParseError(
    "UNSUPPORTED_EXPORT_FORMAT",
    "当前支持 CSV、TSV、JSON、XLSX 和包含这些文件的 ZIP；请导出为受支持格式后再上传。",
  );
}

const FIELD_ALIASES = {
  externalCompoundId: [
    "compoundid",
    "ligandid",
    "ligandname",
    "ligand",
    "moleculeid",
    "moleculename",
    "molname",
    "molid",
    "zincid",
    "enamineid",
    "identifier",
    "name",
    "id",
  ],
  smiles: ["smiles", "canonicalsmiles", "isosmiles", "molecule smiles", "smile"],
  score: ["similarity", "drugclipscore", "drugclip", "clipsimilarity", "score"],
  libraryName: ["libraryname", "compoundlibrary", "ligands library", "library"],
  rank: ["rank", "ranking", "position", "no", "index"],
  vinaDockingScore: ["vinadockingscore", "vinascore", "dockingscore", "vina"],
};

function findHeader(headers, aliases) {
  const normalized = new Map(headers.map((header) => [normalizeKey(header), header]));
  for (const alias of aliases) {
    const original = normalized.get(normalizeKey(alias));
    if (original) return original;
  }
  return null;
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const normalized = String(value).replaceAll(",", "").trim();
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

function normalizeScreeningRows(rawRows, { jobName = "", defaultLibrary = "" } = {}) {
  if (!Array.isArray(rawRows) || !rawRows.length) {
    throw new ExportParseError("EMPTY_EXPORT", "结果文件中没有可解析的数据行");
  }
  const rawHeaders = Object.keys(rawRows[0] || {});
  const headers = [...new Set(rawRows.flatMap((row) => Object.keys(row || {})))];
  const mapped = {
    externalCompoundId: findHeader(headers, FIELD_ALIASES.externalCompoundId),
    smiles: findHeader(headers, FIELD_ALIASES.smiles),
    score: findHeader(headers, FIELD_ALIASES.score),
    libraryName: findHeader(headers, FIELD_ALIASES.libraryName),
    rank: findHeader(headers, FIELD_ALIASES.rank),
    vinaDockingScore: findHeader(headers, FIELD_ALIASES.vinaDockingScore),
  };
  if (!mapped.smiles) {
    throw new ExportParseError("MISSING_SMILES_COLUMN", "结果文件缺少 SMILES 列", { headers });
  }
  if (!mapped.score) {
    throw new ExportParseError("MISSING_SCORE_COLUMN", "结果文件缺少 DrugCLIP score / similarity 列", {
      headers,
    });
  }
  const warnings = [];
  const seenIds = new Map();
  const candidates = rawRows.map((row, index) => {
    const messages = [];
    const smiles = String(row[mapped.smiles] ?? "").trim();
    const score = numberOrNull(row[mapped.score]);
    const vina = mapped.vinaDockingScore ? numberOrNull(row[mapped.vinaDockingScore]) : null;
    let externalId = mapped.externalCompoundId
      ? String(row[mapped.externalCompoundId] ?? "").trim()
      : "";
    if (!externalId) externalId = `DL-${String(index + 1).padStart(6, "0")}`;
    if (!smiles) messages.push("缺少 SMILES");
    if (smiles && (smiles.length < 2 || /\s/.test(smiles))) messages.push("SMILES 含空白或长度异常");
    if (score === null) messages.push("DrugCLIP score 不是有效数字");
    if (mapped.vinaDockingScore && row[mapped.vinaDockingScore] !== "" && vina === null) {
      messages.push("Vina score 不是有效数字");
    }
    const rankValue = mapped.rank ? numberOrNull(row[mapped.rank]) : null;
    const rank = rankValue !== null && rankValue >= 1 ? Math.round(rankValue) : index + 1;
    const seenCount = (seenIds.get(externalId) || 0) + 1;
    seenIds.set(externalId, seenCount);
    if (seenCount > 1) messages.push("同一文件中化合物编号重复");
    return {
      rowIndex: index + 1,
      externalCompoundId: externalId,
      name: mapped.externalCompoundId ? externalId : "",
      libraryName:
        (mapped.libraryName ? String(row[mapped.libraryName] ?? "").trim() : "") ||
        defaultLibrary ||
        jobName,
      smiles,
      score,
      rank,
      vinaDockingScore: vina,
      isValid: messages.length === 0,
      validationMessage: messages.join("；"),
      raw: row,
    };
  });
  const validRows = candidates.filter((item) => item.isValid).length;
  const invalidRows = candidates.length - validRows;
  if (!validRows) {
    throw new ExportParseError("NO_VALID_CANDIDATES", "所有数据行均未通过字段校验，未写入候选结果", {
      mappedFields: mapped,
      headers,
      totalRows: candidates.length,
      invalidRows,
      sampleErrors: candidates.slice(0, 5).map((item) => ({
        row: item.rowIndex,
        message: item.validationMessage,
      })),
    });
  }
  if (invalidRows) warnings.push(`${invalidRows} 行存在字段问题，已保留并标记为待核查`);
  if (!mapped.externalCompoundId) warnings.push("未识别化合物编号列，已按行号生成内部编号");
  if (!mapped.libraryName) warnings.push("未识别分子库列，已使用任务记录中的分子库");
  return {
    candidates,
    validation: {
      headers,
      rawHeaders,
      mappedFields: mapped,
      totalRows: candidates.length,
      validRows,
      invalidRows,
      warnings,
    },
  };
}

module.exports = {
  ExportParseError,
  parseDelimited,
  parseExportBuffer,
  normalizeScreeningRows,
  unzipEntries,
};
