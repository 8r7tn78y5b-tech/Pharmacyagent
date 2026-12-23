import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  parseExportBuffer,
  normalizeScreeningRows,
  ExportParseError,
} = require("../site/backend/spreadsheet.js");

function buildStoredZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const nameBuffer = Buffer.from(name, "utf8");
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    localParts.push(local, nameBuffer, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuffer);
    offset += local.length + nameBuffer.length + data.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

const checks = [];
function assert(condition, label) {
  if (!condition) throw new Error(`检查失败：${label}`);
  checks.push(label);
  console.log(`PASS  ${label}`);
}

const csv = [
  "compound_id,library_name,smiles,similarity,vina_docking_score",
  'C1,"Drug The Whole Genome",CCO,0.91,-6.2',
  'C2,"Drug The Whole Genome",CCN,0.88,-5.8',
].join("\r\n");
const json = JSON.stringify({
  data: {
    items: [
      { ligand_id: "J1", library: "Drug The Whole Genome", smiles: "CCC", drugclip_score: 0.77, vina_score: -5.1 },
    ],
  },
});
const xlsxSheet = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet><sheetData>
<row r="1">
  <c r="A1" t="inlineStr"><is><t>compound_id</t></is></c>
  <c r="B1" t="inlineStr"><is><t>library_name</t></is></c>
  <c r="C1" t="inlineStr"><is><t>smiles</t></is></c>
  <c r="D1" t="inlineStr"><is><t>similarity</t></is></c>
  <c r="E1" t="inlineStr"><is><t>vina_docking_score</t></is></c>
</row>
<row r="2">
  <c r="A2" t="inlineStr"><is><t>X1</t></is></c>
  <c r="B2" t="inlineStr"><is><t>Drug The Whole Genome</t></is></c>
  <c r="C2" t="inlineStr"><is><t>CCO</t></is></c>
  <c r="D2"><v>0.93</v></c>
  <c r="E2"><v>-6.1</v></c>
</row>
<row r="3">
  <c r="A3" t="inlineStr"><is><t>X2</t></is></c>
  <c r="B3" t="inlineStr"><is><t>Drug The Whole Genome</t></is></c>
  <c r="C3" t="inlineStr"><is><t>CCN</t></is></c>
  <c r="D3"><v>0.82</v></c>
  <c r="E3"><v>-5.5</v></c>
</row>
</sheetData></worksheet>`;

const csvParsed = parseExportBuffer(Buffer.from(csv), "result.csv");
const csvNormalized = normalizeScreeningRows(csvParsed.rows);
assert(csvNormalized.validation.validRows === 2 && csvNormalized.candidates[0].score === 0.91, "CSV 引号、CRLF、score 与 Vina 解析");

const jsonParsed = parseExportBuffer(Buffer.from(json), "result.json");
const jsonNormalized = normalizeScreeningRows(jsonParsed.rows);
assert(jsonParsed.format === "json" && jsonNormalized.candidates[0].externalCompoundId === "J1", "嵌套 JSON 结果与别名字段解析");

const zipBuffer = buildStoredZip({ "export/selected_ligands.csv": csv });
const zipParsed = parseExportBuffer(zipBuffer, "result.zip");
const zipNormalized = normalizeScreeningRows(zipParsed.rows);
assert(zipParsed.archiveEntry === "export/selected_ligands.csv" && zipNormalized.validation.validRows === 2, "ZIP 内结果表自动选择与解析");

const xlsxBuffer = buildStoredZip({ "xl/worksheets/sheet1.xml": xlsxSheet });
const xlsxParsed = parseExportBuffer(xlsxBuffer, "result.xlsx");
const xlsxNormalized = normalizeScreeningRows(xlsxParsed.rows);
assert(xlsxNormalized.validation.validRows === 2 && xlsxNormalized.candidates[0].score === 0.93, "XLSX 内联字符串与数值单元格解析");

let missingError = null;
try {
  normalizeScreeningRows([{ foo: "bar", value: "1" }]);
} catch (error) {
  missingError = error;
}
assert(missingError instanceof ExportParseError && missingError.code === "MISSING_SMILES_COLUMN", "缺少关键字段时返回明确错误码");

console.log(`\n导出解析器 ${checks.length} 项测试全部通过。`);

