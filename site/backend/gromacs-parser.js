const path = require("node:path");
const { unpackArchive } = require("./archive");

class GromacsParseError extends Error {
  constructor(code, message, details = null) {
    super(message);
    this.name = "GromacsParseError";
    this.code = code;
    this.details = details;
  }
}

function parseXvg(text) {
  const blocks = [];
  let current = { legends: [], title: "", xLabel: "", yLabel: "", rows: [] };
  const flush = () => {
    if (current.rows.length) blocks.push(current);
    current = { legends: [], title: "", xLabel: "", yLabel: "", rows: [] };
  };
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("&")) {
      flush();
      continue;
    }
    if (line.startsWith("@")) {
      const title = line.match(/@\s+title\s+"([^"]*)"/i);
      if (title) current.title = title[1];
      const xlabel = line.match(/@\s+xaxis\s+label\s+"([^"]*)"/i);
      if (xlabel) current.xLabel = xlabel[1];
      const ylabel = line.match(/@\s+yaxis\s+label\s+"([^"]*)"/i);
      if (ylabel) current.yLabel = ylabel[1];
      const legend = line.match(/@\s+s(\d+)\s+legend\s+"([^"]*)"/i);
      if (legend) current.legends[Number(legend[1])] = legend[2];
      continue;
    }
    if (line.startsWith("#")) continue;
    const values = line.split(/\s+/).map(Number);
    if (values.length >= 2 && values.every((value) => Number.isFinite(value))) {
      current.rows.push(values);
    }
  }
  flush();
  return blocks;
}

function downsample(rows, maxPoints = 320) {
  if (rows.length <= maxPoints) return rows;
  const step = (rows.length - 1) / (maxPoints - 1);
  const result = [];
  for (let index = 0; index < maxPoints; index += 1) {
    result.push(rows[Math.round(index * step)]);
  }
  return result;
}

function seriesStats(values) {
  if (!values.length) return null;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    mean,
    min: Math.min(...values),
    max: Math.max(...values),
    first: values[0],
    last: values[values.length - 1],
  };
}

function isNanometerSeries(name, block) {
  const labels = `${block.yLabel} ${block.legends.join(" ")}`.toLowerCase();
  if (/\bå\b|angstrom|\(a\)|\(å\)/.test(labels)) return false;
  if (/\bnm\b|nanometer/.test(labels)) return true;
  return /rmsd|rmsf|gyrate/.test(name);
}

function parseGromacsArchive(buffer, filename) {
  let entries;
  try {
    entries = unpackArchive(buffer, filename);
  } catch (error) {
    throw new GromacsParseError("INVALID_ARCHIVE", `无法读取 GROMACS 结果归档：${error.message}`);
  }
  if (!entries.size) throw new GromacsParseError("EMPTY_ARCHIVE", "GROMACS 结果归档为空");
  const files = [...entries.keys()];
  const logs = [];
  const xvgSeries = {};
  const recognizedFiles = [];
  const warnings = [];
  let toolVersion = "";

  for (const [name, content] of entries) {
    const base = path.basename(name).toLowerCase();
    if (base.endsWith(".log") || base.endsWith(".out")) {
      const text = content.toString("utf8");
      if (
        /gromacs|mdrun|steepest descents|l-bfgs|starting mdrun|finished mdrun|performance:/i.test(
          text,
        )
      ) {
        logs.push({ name, text });
        recognizedFiles.push(name);
        if (!toolVersion) {
          const version = text.match(/GROMACS version:\s*([^\r\n]+)/i);
          if (version) toolVersion = version[1].trim();
        }
      }
      continue;
    }
    if (!base.endsWith(".xvg")) continue;
    const blocks = parseXvg(content.toString("utf8"));
    if (!blocks.length) continue;
    recognizedFiles.push(name);
    const block = blocks[0];
    const x = block.rows.map((row) => row[0]);
    const rawY = block.rows.map((row) => row[1]);
    const convert = isNanometerSeries(base, block) ? 10 : 1;
    const y = rawY.map((value) => value * convert);
    const sampledX = downsample(x, 320);
    const sampledY = downsample(y, 320);
    const series = sampledX.map((value, index) => [value, sampledY[index]]);
    if (base.includes("rmsd")) {
      const tailCount = Math.max(1, Math.ceil(y.length * 0.2));
      const tail = y.slice(-tailCount);
      xvgSeries.rmsd = {
        name,
        title: block.title || base,
        legend: block.legends[0] || "",
        unit: convert === 10 ? "Å" : "文件原始单位",
        meanTail: tail.reduce((sum, value) => sum + value, 0) / tail.length,
        stats: seriesStats(y),
        xUnit: /time.*\(ps\)|\(ps\)/i.test(block.xLabel) ? "ps" : "",
        series,
      };
    } else if (base.includes("rmsf")) {
      xvgSeries.rmsf = {
        name,
        title: block.title || base,
        unit: convert === 10 ? "Å" : "文件原始单位",
        stats: seriesStats(y),
        series,
      };
    } else if (base.includes("gyrate") || base.includes("rg")) {
      xvgSeries.gyration = {
        name,
        title: block.title || base,
        unit: convert === 10 ? "Å" : "文件原始单位",
        stats: seriesStats(y),
        series,
      };
    } else if (base.includes("hbond")) {
      xvgSeries.hbond = {
        name,
        title: block.title || base,
        unit: "原始单位",
        columns: block.rows[0].length,
        stats: seriesStats(rawY),
        series: downsample(block.rows.map((row) => [row[0], row[1]]), 320),
      };
    } else {
      if (!xvgSeries.other) xvgSeries.other = [];
      xvgSeries.other.push({
        name,
        title: block.title || base,
        unit: convert === 10 ? "Å" : "原始单位",
        stats: seriesStats(y),
        series,
      });
    }
  }

  if (!logs.length && !Object.keys(xvgSeries).length) {
    throw new GromacsParseError(
      "NO_RECOGNIZED_RESULTS",
      "归档中没有找到可识别的 GROMACS .log 或 .xvg 结果文件",
      { files: files.slice(0, 60) },
    );
  }
    const logText = logs.map((log) => log.text).join("\n");
    const stageFiles = files.join("\n").toLowerCase();
    const stages = {
      minimization: /steepest descents|l-bfgs|energy minimization|em\.log/i.test(
        `${stageFiles}\n${logText}`,
      ),
      nvt: /nvt/i.test(stageFiles) || /v-rescale|nose-hoover/i.test(logText),
      npt: /npt/i.test(stageFiles) || /parrinello-rahman|c-rescale/i.test(logText),
      production:
        /production|^md\.log$/im.test(stageFiles) ||
        /finished mdrun/i.test(logText) ||
        Boolean(xvgSeries.rmsd),
    };
    const fatalLines = logText
      .split(/\r?\n/)
      .filter((line) => /fatal error|segmentation fault|error in user input/i.test(line))
      .slice(0, 8);
    if (fatalLines.length) warnings.push(...fatalLines);
    if (!xvgSeries.rmsd) warnings.push("未找到可识别的 RMSD .xvg 文件");
    if (!xvgSeries.rmsf) warnings.push("未找到可识别的 RMSF .xvg 文件");
    if (!xvgSeries.gyration) warnings.push("未找到可识别的回旋半径 .xvg 文件");
    return {
      toolVersion: toolVersion || "未在日志中识别到版本号",
      completed:
        fatalLines.length === 0 &&
        (stages.production || Object.keys(xvgSeries).length > 0),
      stages,
      recognizedFiles,
      warnings,
      logs: logs.map((log) => ({
        name: log.name,
        fatalErrors: log.text
          .split(/\r?\n/)
          .filter((line) => /fatal error|segmentation fault|error in user input/i.test(line))
          .slice(0, 8),
      })),
      metrics: {
        rmsdMeanTail: xvgSeries.rmsd?.meanTail ?? null,
        rmsdUnit: xvgSeries.rmsd?.unit || null,
        rmsfMean: xvgSeries.rmsf?.stats.mean ?? null,
        rmsfMax: xvgSeries.rmsf?.stats.max ?? null,
        rmsfUnit: xvgSeries.rmsf?.unit || null,
        gyrationMean: xvgSeries.gyration?.stats.mean ?? null,
        gyrationUnit: xvgSeries.gyration?.unit || null,
        hbondMean: xvgSeries.hbond?.stats.mean ?? null,
      },
      series: xvgSeries,
    };
}

module.exports = {
  GromacsParseError,
  parseXvg,
  parseGromacsArchive,
};
