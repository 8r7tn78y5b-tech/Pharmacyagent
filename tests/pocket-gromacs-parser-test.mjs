import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { buildZip } = require("../site/backend/archive.js");
const { parsePocketOutput } = require("../site/backend/pocket-parser.js");
const { parseGromacsArchive, parseXvg } = require("../site/backend/gromacs-parser.js");

const checks = [];
function assert(condition, label) {
  if (!condition) throw new Error(`检查失败：${label}`);
  checks.push(label);
  console.log(`PASS  ${label}`);
}

const p2rankPredictions = [
  "rank,score,probability,sas_points,surf_atoms,center_x,center_y,center_z,residue_ids",
  "1,18.42,0.92,61,57,12.4,8.7,21.3,A_718 A_745 A_793 A_797",
  "2,11.08,0.68,42,39,5.1,19.4,16.8,A_766 A_777 A_844",
].join("\n");
const p2rank = parsePocketOutput(
  "p2rank",
  buildZip({ "EGFR_predictions.csv": p2rankPredictions }),
  "p2rank_output.zip",
);
assert(p2rank.pocketCount === 2 && p2rank.pockets[0].rank === 1 && p2rank.pockets[0].center.x === 12.4, "P2Rank predictions.csv 排名、分数与中心坐标解析");
assert(p2rank.pockets[0].residues.includes("A_793"), "P2Rank 口袋残基列表解析");

const fpocketInfo = `Pocket 1 :
\tScore : 0.842
\tDruggability Score : 0.91
\tReal volume : 512.4
\tCent. of mass coordinates (x,y,z) : 11.2 7.8 22.1
Pocket 2 :
\tScore : 0.611
\tDruggability Score : 0.64
\tReal volume : 284.7
\tCent. of mass coordinates (x,y,z) : 5.5 18.2 15.9
`;
const fpocket = parsePocketOutput(
  "fpocket",
  buildZip({ "EGFR_out/EGFR_info.txt": fpocketInfo }),
  "fpocket_output.zip",
);
assert(fpocket.pocketCount === 2 && fpocket.pockets[0].score === 0.842 && fpocket.pockets[0].druggability === 0.91, "fpocket *_info.txt 分数与可成药性解析");
assert(fpocket.pockets[0].volume === 512.4 && fpocket.pockets[0].center.y === 7.8, "fpocket 体积与中心坐标解析");

const xvg = (title, legend, rows) =>
  [
    `@ title "${title}"`,
    '@ xaxis label "Time (ns)"',
    `@ s0 legend "${legend}"`,
    ...rows.map((row) => row.join("  ")),
    "&",
  ].join("\n");
const log = `GROMACS version: 2024.3
Steepest Descents converged
V-rescale temperature coupling is on
C-rescale pressure coupling is on
Finished mdrun on rank 0
Performance: 12.4 ns/day
`;
const gromacsZip = buildZip({
  "run/md.log": log,
  "run/nvt.log": "GROMACS version: 2024.3\nV-rescale temperature coupling is on\nFinished mdrun\n",
  "run/npt.log": "GROMACS version: 2024.3\nC-rescale pressure coupling is on\nFinished mdrun\n",
  "run/rmsd_backbone.xvg": xvg("RMSD", "Backbone after lsq fit to Backbone", [
    [0, 0.0],
    [10, 0.12],
    [20, 0.18],
    [30, 0.15],
    [40, 0.14],
    [50, 0.13],
  ]),
  "run/rmsf_ca.xvg": xvg("RMS fluctuation", "C-alpha", [
    [1, 0.05],
    [2, 0.14],
    [3, 0.08],
  ]),
  "run/gyrate.xvg": xvg("Radius of gyration", "Protein", [
    [0, 2.1],
    [20, 2.05],
    [40, 2.08],
  ]),
});
const gromacs = parseGromacsArchive(gromacsZip, "gromacs_results.zip");
assert(gromacs.toolVersion === "2024.3" && gromacs.completed, "GROMACS 版本、完成状态与阶段日志解析");
assert(gromacs.stages.minimization && gromacs.stages.nvt && gromacs.stages.npt && gromacs.stages.production, "GROMACS 能量最小化、NVT、NPT 与生产阶段识别");
assert(Math.abs(gromacs.metrics.rmsdMeanTail - 1.35) < 0.01, "RMSD 末段均值由 nm 转换为 Å");
assert(Math.abs(gromacs.metrics.rmsfMax - 1.4) < 0.001, "RMSF 最大值由 nm 转换为 Å");
assert(gromacs.series.rmsd.series.length === 6, "XVG 曲线数据可供前端绘图");

let parseError = null;
try {
  parseGromacsArchive(buildZip({ "notes.txt": "no results" }), "bad.zip");
} catch (error) {
  parseError = error;
}
assert(parseError?.code === "NO_RECOGNIZED_RESULTS", "无 GROMACS 结果文件的归档被明确拒绝");

console.log(`\n口袋与 GROMACS 解析器 ${checks.length} 项测试全部通过。`);

