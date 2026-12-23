import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { buildZip } = require("../site/backend/archive.js");
const {
  parseAdmetResult,
  parseHdockResult,
  parseHaddockResult,
} = require("../site/backend/module-parsers.js");

const checks = [];
function assert(condition, label) {
  if (!condition) throw new Error(`检查失败：${label}`);
  checks.push(label);
  console.log(`PASS  ${label}`);
}

const candidates = [
  { id: "cand_1", externalCompoundId: "DL-CMP-001", smiles: "CCO" },
  { id: "cand_2", externalCompoundId: "DL-CMP-002", smiles: "CCN" },
];
const admetCsv = [
  "Molecule Name,SMILES,hERG blocker,DILI,Ames mutagenicity,LogS",
  "DL-CMP-001,CCO,0.12,0.21,0.08,-0.82",
  "UNKNOWN-X,CCC,0.55,0.44,0.23,-2.10",
].join("\n");
const admet = parseAdmetResult(Buffer.from(admetCsv), "admetlab3.csv", candidates);
assert(admet.rowCount === 2 && admet.matchedCount === 1 && admet.unmatchedCount === 1, "ADMETlab 结果按候选编号匹配并统计未匹配行");
assert(admet.rows[0].candidateId === "cand_1" && admet.rows[0].data["hERG blocker"] === "0.12", "ADMETlab 动态保留预测端点列");
assert(admet.rows[1].matched === false && admet.warnings.length === 1, "未匹配 ADMET 行被保留并给出提示");

const hdockZip = buildZip({
  "hdock_scores.csv": [
    "Model,Docking Score,Confidence Score,RMSD",
    "model_1.pdb,-132.45,0.91,0.0",
    "model_2.pdb,-118.20,0.82,2.4",
  ].join("\n"),
  "model_1.pdb": "HEADER HDOCK MODEL 1\nEND\n",
  "model_2.pdb": "HEADER HDOCK MODEL 2\nEND\n",
});
const hdock = parseHdockResult(hdockZip, "hdock_results.zip");
assert(hdock.modelCount === 2 && hdock.topScore === -132.45 && hdock.topModel === "model_1.pdb", "HDOCK 评分表解析为模型、分数与最佳模型");
assert(hdock.structureFiles.length === 2 && hdock.warnings.length === 0, "HDOCK 结果保留 PDB 结构文件列表");

const haddockZip = buildZip({
  "cluster1/model1.pdb": "REMARK HADDOCK score: -86.4\nATOM 1 N GLY A 1 0.0 0.0 0.0\nEND\n",
  "cluster1/model2.pdb": "REMARK HADDOCK score: -80.1\nATOM 1 N GLY A 1 0.0 0.0 0.0\nEND\n",
  "cluster2/model1.pdb": "REMARK HADDOCK score: -77.5\nATOM 1 N GLY A 1 0.0 0.0 0.0\nEND\n",
});
const haddock = parseHaddockResult(haddockZip, "haddock_results.zip");
assert(haddock.modelCount === 3 && haddock.bestScore === -86.4 && haddock.bestModel === "model1.pdb", "HADDOCK 模型 REMARK 评分与最佳模型解析");
assert(haddock.clusterCount === 2 && haddock.clusters.includes("cluster1"), "HADDOCK 簇信息从归档目录提取");

let missing = null;
try {
  parseHdockResult(buildZip({ "notes.txt": "empty" }), "bad.zip");
} catch (error) {
  missing = error;
}
assert(missing?.code === "HDOCK_NO_SCORE_TABLE", "没有评分表的 HDOCK 归档被明确拒绝");

console.log(`\nADMET / HDOCK / HADDOCK 解析器 ${checks.length} 项测试全部通过。`);

