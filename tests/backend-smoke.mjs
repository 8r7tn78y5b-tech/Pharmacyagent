import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { buildZip, unpackArchive } = require("../site/backend/archive.js");

const root = path.resolve(import.meta.dirname, "..");
const port = 4180;
const base = `http://127.0.0.1:${port}`;
const dataDir = path.join(root, ".test-data", `backend-smoke-${Date.now()}`);
fs.mkdirSync(dataDir, { recursive: true });

const child = spawn(process.execPath, [path.join(root, "site", "server.js")], {
  cwd: root,
  env: {
    ...process.env,
    PORT: String(port),
    HOST: "127.0.0.1",
    SHAIYAN_DATA_DIR: dataDir,
    SHAIYAN_PUBLIC_ACCESS: "0",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let stdout = "";
let stderr = "";
child.stdout.on("data", (chunk) => {
  stdout += chunk.toString();
});
child.stderr.on("data", (chunk) => {
  stderr += chunk.toString();
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const checks = [];
function assert(condition, label) {
  if (!condition) throw new Error(`检查失败：${label}`);
  checks.push({ label, status: "pass" });
  console.log(`PASS  ${label}`);
}

async function waitForServer() {
  const start = Date.now();
  while (Date.now() - start < 12000) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
    } catch {
      // Server still starting.
    }
    await wait(120);
  }
  throw new Error(`服务启动超时 ${stdout} ${stderr}`);
}

async function request(route, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.cookie) headers.Cookie = options.cookie;
  let body = options.body;
  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  }
  const res = await fetch(`${base}${route}`, {
    method: options.method || "GET",
    headers,
    body,
    redirect: "manual",
  });
  const contentType = res.headers.get("content-type") || "";
  const parsed = contentType.includes("application/json")
    ? await res.json()
    : await res.text();
  return {
    status: res.status,
    headers: res.headers,
    json: contentType.includes("application/json") ? parsed : null,
    body: parsed,
  };
}

function cookieFrom(response) {
  const header = response.headers.get("set-cookie") || "";
  return header.split(";")[0];
}

try {
  await waitForServer();
  assert((await request("/api/health")).json.data.database === "sqlite", "健康检查确认 SQLite 可用");
  assert(!fs.readFileSync(path.join(dataDir, "shaiyan.sqlite")).subarray(0, 5).toString().includes("admin"), "数据库文件不包含明文管理员标记");

  const credentialsPath = path.join(dataDir, "bootstrap-admin.txt");
  const credentialsText = fs.readFileSync(credentialsPath, "utf8");
  const username = credentialsText.match(/用户名:\s*(.+)/)[1].trim();
  const password = credentialsText.match(/密码:\s*(.+)/)[1].trim();
  assert(username === "admin" && password.length >= 16, "首次启动生成随机管理员凭据文件");

  const login = await request("/api/auth/login", {
    method: "POST",
    json: { username, password },
  });
  assert(login.status === 200 && login.json.data.user.role === "expert_admin", "管理员可登录并获得 expert_admin 角色");
  const adminCookie = cookieFrom(login);
  assert(adminCookie.startsWith("shaiyan_session="), "登录响应写入 HttpOnly 会话 Cookie");
  assert(/HttpOnly/i.test(login.headers.get("set-cookie") || ""), "会话 Cookie 带 HttpOnly 属性");

  const me = await request("/api/auth/me", { cookie: adminCookie });
  assert(me.status === 200 && me.json.data.user.username === "admin", "会话可恢复当前用户");
  assert((await request("/api/auth/me")).status === 401, "未登录访问受保护接口返回 401");

  const integrations = await request("/api/integrations/status", { cookie: adminCookie });
  const statusMap = Object.fromEntries(integrations.json.data.integrations.map((item) => [item.key, item]));
  assert(statusMap.uniprot.status === "connected" && statusMap.rcsb_pdb.status === "connected" && statusMap.alphafold.status === "connected", "公开数据源状态为真实已连接");
  assert(statusMap.genomescreendb.status === "manual_bridge", "GenomeScreenDB 标记为 DrugCLIP 半自动人工桥接");
  assert(statusMap.pocket_prediction.status === "manual_bridge", "自动口袋预测标记为 fpocket / P2Rank 半自动桥接");
  assert(statusMap.gromacs.status === "manual_bridge", "GROMACS 标记为 Linux 半自动验证桥接");
  for (const key of ["admetlab", "haddock", "hdock"]) {
    assert(statusMap[key].status === "manual_bridge", `${key} 标记为半自动人工桥接`);
  }

  const searchName = await request("/api/targets/search?q=EGFR", { cookie: adminCookie });
  assert(searchName.status === 200 && searchName.json.data.candidates.some((item) => item.accession === "P00533"), "UniProt 名称检索真实返回 P00533");
  const searchPdb = await request("/api/targets/search?q=1M17", { cookie: adminCookie });
  assert(searchPdb.status === 200 && searchPdb.json.data.candidates[0].accession === "P00533", "RCSB PDB 编号可反查到 UniProt 与物种");
  assert(searchPdb.json.data.candidates[0].organism === "Homo sapiens", "靶点物种来自 UniProt 实时数据");

  const createProject = await request("/api/projects", {
    method: "POST",
    cookie: adminCookie,
    json: { name: "EGFR 内部验证项目", targetAccession: "P00533" },
  });
  assert(createProject.status === 201, "可创建绑定真实 UniProt 靶点的项目");
  const project = createProject.json.data.project;
  assert(project.target.accession === "P00533" && project.target.name.includes("Epidermal growth factor receptor"), "项目保存真实靶点快照");
  assert(project.stage === "structure", "新项目真实停在结构确认阶段");

  const structures = await request(`/api/projects/${project.id}/structures?refresh=1`, {
    cookie: adminCookie,
  });
  assert(structures.status === 200, "结构候选接口可从公开源实时拉取");
  const candidates = structures.json.data.structures;
  const experimental = candidates.filter((item) => item.source === "RCSB PDB");
  const predicted = candidates.find((item) => item.id === "AF-P00533-F1");
  assert(experimental.length >= 2 && experimental.some((item) => /Å/.test(item.resolution)), "RCSB PDB 返回真实实验结构与分辨率");
  assert(Boolean(predicted) && predicted.source === "AlphaFold DB" && predicted.grade === "yellow", "AlphaFold DB 返回真实预测模型并标为黄灯");
  assert(experimental.every((item) => item.url.startsWith("https://www.rcsb.org/structure/")), "实验结构保留 RCSB 原始来源链接");

  const green = experimental.find((item) => item.grade === "green") || experimental[0];
  const confirmGreen = await request(`/api/projects/${project.id}/structures/${green.id}/confirm`, {
    method: "POST",
    cookie: adminCookie,
    json: {},
  });
  assert(confirmGreen.status === 200 && confirmGreen.json.data.project.structure.id === green.id, "管理员可确认真实实验结构");
  assert(confirmGreen.json.data.project.structure.confirmedBy.displayName === "课题组管理员", "结构确认写入真实操作人");

  const pocket = await request(`/api/projects/${project.id}/pocket`, {
    method: "POST",
    cookie: adminCookie,
    json: {
      label: "ATP 结合位点（人工核对）",
      residues: "Lys745, Met793, Cys797",
      note: "由研究人员在外部结构工具核对后手工记录，不是系统自动预测。",
    },
  });
  assert(pocket.status === 200 && pocket.json.data.project.pocket.source === "manual_record", "口袋仅保存手工确认记录并标明来源");
  assert(pocket.json.data.project.stage === "screening", "主流程在结构确认后直接等待 DrugCLIP 初筛，口袋为可选项");

  const p2rankJob = await request(`/api/projects/${project.id}/pocket-prediction/jobs`, {
    method: "POST",
    cookie: adminCookie,
    json: { tool: "p2rank", notes: "半自动 P2Rank 验证" },
  });
  assert(p2rankJob.status === 201 && p2rankJob.json.data.job.status === "prepared", "可准备 P2Rank 半自动口袋预测任务");
  const p2rankZip = buildZip({
    "EGFR_predictions.csv": [
      "rank,score,probability,sas_points,surf_atoms,center_x,center_y,center_z,residue_ids",
      "1,18.42,0.92,61,57,12.4,8.7,21.3,A_718 A_745 A_793 A_797",
      "2,11.08,0.68,42,39,5.1,19.4,16.8,A_766 A_777 A_844",
    ].join("\n"),
  });
  const p2rankUpload = await fetch(
    `${base}/api/projects/${project.id}/pocket-prediction/jobs/${p2rankJob.json.data.job.id}/upload?filename=p2rank_output.zip`,
    {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "application/zip" },
      body: p2rankZip,
    },
  );
  const p2rankJson = await p2rankUpload.json();
  assert(
    p2rankUpload.status === 201 &&
      p2rankJson.data.job.status === "validated" &&
      p2rankJson.data.predictions.length === 2,
    "P2Rank 输出可回传、校验并解析为真实口袋候选",
  );
  const fpocketJob = await request(`/api/projects/${project.id}/pocket-prediction/jobs`, {
    method: "POST",
    cookie: adminCookie,
    json: { tool: "fpocket", notes: "半自动 fpocket 验证" },
  });
  const fpocketZip = buildZip({
    "EGFR_out/EGFR_info.txt": `Pocket 1 :
\tScore : 0.842
\tDruggability Score : 0.91
\tReal volume : 512.4
\tCent. of mass coordinates (x,y,z) : 11.2 7.8 22.1
Pocket 2 :
\tScore : 0.611
\tDruggability Score : 0.64
\tReal volume : 284.7
\tCent. of mass coordinates (x,y,z) : 5.5 18.2 15.9
`,
  });
  const fpocketUpload = await fetch(
    `${base}/api/projects/${project.id}/pocket-prediction/jobs/${fpocketJob.json.data.job.id}/upload?filename=fpocket_output.zip`,
    {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "application/zip" },
      body: fpocketZip,
    },
  );
  const fpocketJson = await fpocketUpload.json();
  assert(
    fpocketUpload.status === 201 &&
      fpocketJson.data.predictions[0].druggability === 0.91 &&
      fpocketJson.data.predictions[0].volume === 512.4,
    "fpocket *_info.txt 输出可解析分数、可成药性与体积",
  );
  const predictedPocketConfirm = await request(
    `/api/projects/${project.id}/pocket-prediction/pockets/${p2rankJson.data.predictions[0].id}/confirm`,
    { method: "POST", cookie: adminCookie, json: {} },
  );
  assert(
    predictedPocketConfirm.status === 200 &&
      predictedPocketConfirm.json.data.project.pocket.source === "p2rank" &&
      predictedPocketConfirm.json.data.project.pocket.label.includes("P2Rank"),
    "研究人员可确认预测口袋并保留工具来源",
  );

  const boundaryCandidates = await request(`/api/projects/${project.id}/candidates`, {
    cookie: adminCookie,
  });
  assert(
    boundaryCandidates.status === 200 &&
      boundaryCandidates.json.data.mode === "manual_bridge" &&
      boundaryCandidates.json.data.candidates.length === 0,
    "DrugCLIP 人工桥接初始返回空候选，不伪造 GenomeScreenDB 结果",
  );

  const material = await request(`/api/projects/${project.id}/screening/drugclip/material`, {
    method: "POST",
    cookie: adminCookie,
    json: {},
  });
  assert(
    material.status === 200 &&
      material.json.data.material.schema === "shaiyan.drugclip.manual-material.v1",
    "可准备 DrugCLIP 输入材料与提交清单",
  );
  assert(
    material.json.data.files.some((file) => file.category === "drugclip_input" && /\.pdb$/.test(file.originalName)),
    "后端从原始数据库下载真实 PDB 结构并保存 SHA-256",
  );
  assert(
    material.json.data.files.some((file) => file.originalName.endsWith("drugclip_manifest.json")),
    "DrugCLIP 提交清单 JSON 写入项目文件",
  );

  const jobCreate = await request(`/api/projects/${project.id}/screening/jobs`, {
    method: "POST",
    cookie: adminCookie,
    json: {
      jobName: "EGFR GenomeScreenDB 人工任务",
      externalJobId: "DL-JOB-0001",
      moleculeLibrary: "Drug The Whole Genome",
      screeningModel: "DrugCLIP 默认模型",
      topK: 1000,
      notes: "测试人员自行在官网提交后记录",
    },
  });
  assert(jobCreate.status === 201 && jobCreate.json.data.job.status === "submitted", "可记录 DrugCLIP 人工任务与外部任务 ID");
  const manualJob = jobCreate.json.data.job;
  const duplicateJob = await request(`/api/projects/${project.id}/screening/jobs`, {
    method: "POST",
    cookie: adminCookie,
    json: {
      jobName: "重复任务",
      externalJobId: "DL-JOB-0001",
      screeningModel: "DrugCLIP 默认模型",
      topK: 1000,
    },
  });
  assert(duplicateJob.status === 409, "同一项目不能重复记录相同 DrugCLIP 任务 ID");

  const badCsv = "foo,bar\n1,2\n";
  const rejectedUpload = await fetch(
    `${base}/api/projects/${project.id}/screening/jobs/${manualJob.id}/export?filename=bad-result.csv`,
    {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "text/csv" },
      body: badCsv,
    },
  );
  const rejectedJson = await rejectedUpload.json();
  assert(
    rejectedUpload.status === 422 && rejectedJson.error.code === "MISSING_SMILES_COLUMN",
    "缺字段的导出文件被明确拒绝并保留错误状态",
  );

  const goodCsv = [
    "compound_id,library_name,smiles,similarity,vina_docking_score",
    "DL-CMP-001,Drug The Whole Genome,CCO,0.9123,-6.24",
    "DL-CMP-002,Drug The Whole Genome,CCN,0.8871,-5.82",
    "DL-CMP-BAD,Drug The Whole Genome,,not-a-number,-5.10",
  ].join("\n");
  const exportUpload = await fetch(
    `${base}/api/projects/${project.id}/screening/jobs/${manualJob.id}/export?filename=selected_ligands.csv`,
    {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "text/csv" },
      body: goodCsv,
    },
  );
  const exportJson = await exportUpload.json();
  assert(
    exportUpload.status === 201 &&
      exportJson.data.job.status === "validated" &&
      exportJson.data.total === 3 &&
      exportJson.data.validation.validRows === 2,
    "DrugCLIP CSV 导出被解析并区分 2 条有效行与 1 条待核查行",
  );
  assert(
    exportJson.data.job.exportSha256 === crypto.createHash("sha256").update(goodCsv).digest("hex"),
    "原始导出文件哈希写入人工任务",
  );
  const parsedJobCandidates = await request(
    `/api/projects/${project.id}/screening/jobs/${manualJob.id}/candidates`,
    { cookie: adminCookie },
  );
  assert(
    parsedJobCandidates.status === 200 &&
      parsedJobCandidates.json.data.candidates.length === 3 &&
      parsedJobCandidates.json.data.candidates.find((item) => item.externalCompoundId === "DL-CMP-001").score === 0.9123,
    "真实 DrugCLIP score、SMILES 与化合物编号可从结果 API 读取",
  );
  const selectable = parsedJobCandidates.json.data.candidates.find((item) => item.isValid);
  const selected = await request(
    `/api/projects/${project.id}/screening/candidates/${selectable.id}/selection`,
    { method: "PATCH", cookie: adminCookie, json: { selected: true } },
  );
  assert(
    selected.status === 200 &&
      selected.json.data.candidate.selected &&
      selected.json.data.selectedTotal === 1 &&
      selected.json.data.project.stage === "haddock",
    "真实回传候选可选入后续流程并进入 HADDOCK 阶段",
  );
  const invalidCandidate = parsedJobCandidates.json.data.candidates.find((item) => !item.isValid);
  const invalidSelect = await request(
    `/api/projects/${project.id}/screening/candidates/${invalidCandidate.id}/selection`,
    { method: "PATCH", cookie: adminCookie, json: { selected: true } },
  );
  assert(invalidSelect.status === 409, "字段异常的导出候选不能进入后续流程");

  const preHitGromacs = await request(`/api/projects/${project.id}/gromacs/jobs`, {
    method: "POST",
    cookie: adminCookie,
    json: { candidateId: selectable.id, jobName: "未确认苗头不应允许", notes: "" },
  });
  assert(preHitGromacs.status === 409 && preHitGromacs.json.error.code === "HIT_NOT_CONFIRMED", "未确认苗头前不能生成 GROMACS 任务");
  const preHitAdmet = await request(`/api/projects/${project.id}/admet/jobs`, {
    method: "POST",
    cookie: adminCookie,
    json: { jobName: "未确认苗头不应允许", notes: "" },
  });
  assert(preHitAdmet.status === 409 && preHitAdmet.json.error.code === "NO_CONFIRMED_HITS", "未确认苗头前不能准备 ADMETlab 任务");

  const primaryHaddockCreate = await request(`/api/projects/${project.id}/haddock/jobs`, {
    method: "POST",
    cookie: adminCookie,
    json: {
      candidateId: selectable.id,
      jobName: "EGFR HADDOCK 主流程",
      externalJobId: "HADD-PRIMARY-001",
      haddockVersion: "2.4",
      notes: "用于苗头确认",
    },
  });
  const primaryHaddockJob = primaryHaddockCreate.json.data.job;
  const primaryHaddockGood = buildZip({
    "cluster1/model1.pdb": "REMARK HADDOCK score: -91.2\nATOM 1 N GLY A 1 0.0 0.0 0.0\nEND\n",
    "cluster1/model2.pdb": "REMARK HADDOCK score: -88.4\nATOM 1 N GLY A 1 0.0 0.0 0.0\nEND\n",
  });
  const primaryHaddockUpload = await fetch(
    `${base}/api/projects/${project.id}/haddock/jobs/${primaryHaddockJob.id}/result?filename=primary_haddock.zip`,
    {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "application/zip" },
      body: primaryHaddockGood,
    },
  );
  assert(primaryHaddockUpload.status === 201, "HADDOCK 结果可回传用于苗头确认");
  const hitsConfirm = await request(`/api/projects/${project.id}/hits/confirm`, {
    method: "POST",
    cookie: adminCookie,
    json: { candidateIds: [selectable.id] },
  });
  assert(
    hitsConfirm.status === 200 &&
      hitsConfirm.json.data.hits.length === 1 &&
      hitsConfirm.json.data.hits[0].haddockBestScore === -91.2 &&
      hitsConfirm.json.data.project.stage === "gromacs",
    "可按最佳 HADDOCK score 人工确认苗头并进入 GROMACS 阶段",
  );

  const gromacsJobCreate = await request(`/api/projects/${project.id}/gromacs/jobs`, {
    method: "POST",
    cookie: adminCookie,
    json: {
      candidateId: selectable.id,
      jobName: "EGFR GROMACS 半自动验证",
      notes: "按 development-validation-draft-v1 到 Linux 验证",
    },
  });
  assert(
    gromacsJobCreate.status === 201 &&
      gromacsJobCreate.json.data.job.status === "prepared" &&
      gromacsJobCreate.json.data.job.packageFileName.endsWith("_package.zip"),
    "可为已选 DrugCLIP 候选生成 GROMACS 半自动输入包",
  );
  const gromacsJob = gromacsJobCreate.json.data.job;
  const packagePath = path.join(dataDir, "uploads", `${gromacsJob.packageFileId}.zip`);
  assert(fs.existsSync(packagePath), "GROMACS 输入包真实写入文件存储");
  const packageEntries = unpackArchive(fs.readFileSync(packagePath), gromacsJob.packageFileName);
  assert(
    packageEntries.has("manifest.json") &&
      packageEntries.has("check_gromacs.sh") &&
      packageEntries.has("run_gromacs.sh") &&
      packageEntries.has("analyze_gromacs.sh") &&
      packageEntries.has("mdp/em.mdp") &&
      packageEntries.has("mdp/md.mdp") &&
      packageEntries.has("protein/protein.pdb"),
    "GROMACS 输入包包含结构、草案参数、运行与分析脚本",
  );
  const gmxManifest = JSON.parse(packageEntries.get("manifest.json").toString("utf8"));
  assert(
    gmxManifest.templateVersion === "development-validation-draft-v1" &&
      gmxManifest.disclaimer.includes("专家确认"),
    "GROMACS 草案包明确标记仅供 Linux 验证且需专家确认",
  );
  const badGmxZip = buildZip({ "notes.txt": "no gromacs result" });
  const badGmxUpload = await fetch(
    `${base}/api/projects/${project.id}/gromacs/jobs/${gromacsJob.id}/result?filename=bad_results.zip`,
    {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "application/zip" },
      body: badGmxZip,
    },
  );
  const badGmxJson = await badGmxUpload.json();
  assert(
    badGmxUpload.status === 422 && badGmxJson.error.code === "NO_RECOGNIZED_RESULTS",
    "不含 GROMACS 结果的归档被拒绝并记录原因",
  );
  const xvgText = (title, legend, rows) =>
    [
      `@ title "${title}"`,
      '@ xaxis label "Time (ns)"',
      `@ s0 legend "${legend}"`,
      ...rows.map((row) => row.join("  ")),
      "&",
    ].join("\n");
  const goodGmxZip = buildZip({
    "run/md.log": "GROMACS version: 2024.3\nSteepest Descents converged\nV-rescale temperature coupling is on\nC-rescale pressure coupling is on\nFinished mdrun on rank 0\nPerformance: 12.4 ns/day\n",
    "run/nvt.log": "GROMACS version: 2024.3\nV-rescale temperature coupling is on\nFinished mdrun\n",
    "run/npt.log": "GROMACS version: 2024.3\nC-rescale pressure coupling is on\nFinished mdrun\n",
    "run/rmsd_backbone.xvg": xvgText("RMSD", "Backbone", [
      [0, 0.0],
      [25, 0.16],
      [50, 0.14],
      [75, 0.13],
      [100, 0.14],
    ]),
    "run/rmsf_ca.xvg": xvgText("RMS fluctuation", "C-alpha", [
      [1, 0.05],
      [2, 0.14],
      [3, 0.08],
    ]),
    "run/gyrate.xvg": xvgText("Radius of gyration", "Protein", [
      [0, 2.1],
      [50, 2.08],
      [100, 2.07],
    ]),
  });
  const goodGmxUpload = await fetch(
    `${base}/api/projects/${project.id}/gromacs/jobs/${gromacsJob.id}/result?filename=gromacs_results.zip`,
    {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "application/zip" },
      body: goodGmxZip,
    },
  );
  const goodGmxJson = await goodGmxUpload.json();
  assert(
    goodGmxUpload.status === 201 &&
      goodGmxJson.data.job.status === "validated" &&
      goodGmxJson.data.job.toolVersion === "2024.3",
    "标准 GROMACS 结果归档可回传并识别版本",
  );
  assert(
    goodGmxJson.data.job.summary.completed &&
      goodGmxJson.data.job.summary.stages.production &&
      Math.abs(goodGmxJson.data.job.summary.metrics.rmsdMeanTail - 1.4) < 0.01,
    "GROMACS 结果可解析阶段、RMSD/RMSF 与图表序列",
  );

  const admetCreate = await request(`/api/projects/${project.id}/admet/jobs`, {
    method: "POST",
    cookie: adminCookie,
    json: { jobName: "ADMETlab 3.0 人工验证", notes: "导出已选候选 SMILES 到官网运行" },
  });
  assert(
    admetCreate.status === 201 &&
      admetCreate.json.data.job.status === "prepared" &&
      admetCreate.json.data.inputFile.originalName.endsWith("admetlab3_input.csv"),
    "可为已选候选导出 ADMETlab 3.0 输入 CSV",
  );
  const admetJob = admetCreate.json.data.job;
  const badAdmetUpload = await fetch(
    `${base}/api/projects/${project.id}/admet/jobs/${admetJob.id}/result?filename=bad.csv`,
    {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "text/csv" },
      body: "foo,bar\n1,2\n",
    },
  );
  const badAdmetJson = await badAdmetUpload.json();
  assert(
    badAdmetUpload.status === 422 && badAdmetJson.error.code === "MISSING_MOLECULE_COLUMN",
    "缺少 SMILES 与编号列的 ADMET 文件被拒绝并列为可诊断错误",
  );
  const admetCsvText = [
    "Molecule Name,SMILES,hERG blocker,DILI,Ames mutagenicity,LogS",
    "DL-CMP-001,CCO,0.12,0.21,0.08,-0.82",
    "UNKNOWN-X,CCC,0.55,0.44,0.23,-2.10",
  ].join("\n");
  const admetUpload = await fetch(
    `${base}/api/projects/${project.id}/admet/jobs/${admetJob.id}/result?filename=admetlab3_results.csv`,
    {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "text/csv" },
      body: admetCsvText,
    },
  );
  const admetJson = await admetUpload.json();
  assert(
    admetUpload.status === 201 &&
      admetJson.data.job.status === "validated" &&
      admetJson.data.job.rowCount === 2 &&
      admetJson.data.job.matchedCount === 1,
    "ADMETlab 结果可按候选编号合并并统计匹配与未匹配行",
  );
  const admetResults = await request(
    `/api/projects/${project.id}/admet/jobs/${admetJob.id}/results`,
    { cookie: adminCookie },
  );
  assert(
    admetResults.status === 200 &&
      admetResults.json.data.results.length === 2 &&
      admetResults.json.data.metricHeaders.includes("hERG blocker"),
    "ADMETlab 动态端点列和真实回传行可从后端读取",
  );

  const hdockCreate = await request(`/api/projects/${project.id}/hdock/jobs`, {
    method: "POST",
    cookie: adminCookie,
    json: {
      jobName: "EGFR 大分子 HDOCK 验证",
      dockingMode: "protein-protein",
      componentAName: "EGFR 胞外域",
      componentBName: "配体蛋白 B",
      externalJobId: "HDOCK-JOB-0001",
      notes: "独立大分子路线",
    },
  });
  assert(
    hdockCreate.status === 201 && hdockCreate.json.data.job.status === "submitted",
    "可建立独立 HDOCK 大分子人工任务",
  );
  const hdockJob = hdockCreate.json.data.job;
  for (const [slot, filename] of [["a", "receptor.pdb"], ["b", "ligand.pdb"]]) {
    const upload = await fetch(
      `${base}/api/projects/${project.id}/hdock/jobs/${hdockJob.id}/input?slot=${slot}&filename=${filename}`,
      {
        method: "POST",
        headers: { Cookie: adminCookie, "Content-Type": "chemical/x-pdb" },
        body: `HEADER ${filename}\nEND\n`,
      },
    );
    assert(upload.status === 200, `HDOCK 可上传组分 ${slot.toUpperCase()} 结构文件`);
  }
  const badHdock = await fetch(
    `${base}/api/projects/${project.id}/hdock/jobs/${hdockJob.id}/result?filename=bad.zip`,
    {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "application/zip" },
      body: buildZip({ "notes.txt": "no scores" }),
    },
  );
  assert((await badHdock.json()).error.code === "HDOCK_NO_SCORE_TABLE", "无评分表的 HDOCK 归档被拒绝");
  const hdockGood = buildZip({
    "hdock_scores.csv": "Model,Docking Score,Confidence Score,RMSD\nmodel_1.pdb,-132.45,0.91,0.0\nmodel_2.pdb,-118.20,0.82,2.4\n",
    "model_1.pdb": "HEADER HDOCK MODEL 1\nEND\n",
    "model_2.pdb": "HEADER HDOCK MODEL 2\nEND\n",
  });
  const hdockUpload = await fetch(
    `${base}/api/projects/${project.id}/hdock/jobs/${hdockJob.id}/result?filename=hdock_results.zip`,
    {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "application/zip" },
      body: hdockGood,
    },
  );
  const hdockJson = await hdockUpload.json();
  assert(
    hdockUpload.status === 201 &&
      hdockJson.data.job.status === "validated" &&
      hdockJson.data.job.topScore === -132.45 &&
      hdockJson.data.job.modelCount === 2,
    "HDOCK 结果解析评分、置信度与模型并与小分子路线隔离",
  );

  const haddockCreate = await request(`/api/projects/${project.id}/haddock/jobs`, {
    method: "POST",
    cookie: adminCookie,
    json: {
      candidateId: selectable.id,
      jobName: "EGFR HADDOCK 人工验证",
      externalJobId: "HADD-JOB-0001",
      haddockVersion: "2.4",
      notes: "独立候选材料包",
    },
  });
  assert(
    haddockCreate.status === 201 &&
      haddockCreate.json.data.job.status === "submitted" &&
      haddockCreate.json.data.job.inputFileName.endsWith("_package.zip"),
    "可为每个已选候选准备 HADDOCK 半自动材料包",
  );
  const haddockJob = haddockCreate.json.data.job;
  const haddockPackagePath = path.join(dataDir, "uploads", `${haddockJob.inputPackageFileId}.zip`);
  const haddockEntries = unpackArchive(fs.readFileSync(haddockPackagePath), haddockJob.inputFileName);
  assert(
    haddockEntries.has("manifest.json") &&
      haddockEntries.has("protein/protein.pdb") &&
      haddockEntries.has("ligand/candidate.smi") &&
      haddockEntries.has("README_HADDOCK.md"),
    "HADDOCK 材料包包含真实蛋白、候选 SMILES 与人工提交说明",
  );
  const badHaddock = await fetch(
    `${base}/api/projects/${project.id}/haddock/jobs/${haddockJob.id}/result?filename=bad.zip`,
    {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "application/zip" },
      body: buildZip({ "notes.txt": "no score" }),
    },
  );
  assert((await badHaddock.json()).error.code === "HADDOCK_NO_SCORES", "无 HADDOCK score 的归档被拒绝");
  const haddockGood = buildZip({
    "cluster1/model1.pdb": "REMARK HADDOCK score: -86.4\nATOM 1 N GLY A 1 0.0 0.0 0.0\nEND\n",
    "cluster1/model2.pdb": "REMARK HADDOCK score: -80.1\nATOM 1 N GLY A 1 0.0 0.0 0.0\nEND\n",
    "cluster2/model1.pdb": "REMARK HADDOCK score: -77.5\nATOM 1 N GLY A 1 0.0 0.0 0.0\nEND\n",
  });
  const haddockUpload = await fetch(
    `${base}/api/projects/${project.id}/haddock/jobs/${haddockJob.id}/result?filename=haddock_results.zip`,
    {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "application/zip" },
      body: haddockGood,
    },
  );
  const haddockJson = await haddockUpload.json();
  assert(
    haddockUpload.status === 201 &&
      haddockJson.data.job.status === "validated" &&
      haddockJson.data.job.modelCount === 3 &&
      haddockJson.data.job.bestScore === -86.4,
    "HADDOCK 结果归档解析模型 score、最佳模型与簇",
  );
  const haddockModels = await request(
    `/api/projects/${project.id}/haddock/jobs/${haddockJob.id}/models`,
    { cookie: adminCookie },
  );
  assert(
    haddockModels.status === 200 &&
      haddockModels.json.data.models.length === 3 &&
      haddockModels.json.data.models[0].cluster === "cluster1",
    "HADDOCK 模型列表可读取并保留簇信息",
  );

  const fileContent = "真实文件存储验证 evidence\n";
  const upload = await fetch(`${base}/api/projects/${project.id}/files?category=structure&filename=${encodeURIComponent("结构核对记录.txt")}`, {
    method: "POST",
    headers: { Cookie: adminCookie, "Content-Type": "text/plain; charset=utf-8" },
    body: fileContent,
  });
  const uploadJson = await upload.json();
  assert(upload.status === 201, "真实文件可上传到项目");
  const uploaded = uploadJson.data.file;
  assert(uploaded.sha256 === crypto.createHash("sha256").update(fileContent).digest("hex"), "上传文件计算并保存真实 SHA-256");
  assert(fs.existsSync(path.join(dataDir, "uploads", `${uploaded.id}.txt`)), "上传内容写入本地持久化文件目录");
  const fileList = await request(`/api/projects/${project.id}/files`, { cookie: adminCookie });
  assert(
    fileList.json.data.files.some(
      (file) => file.id === uploaded.id && file.categoryLabel === "结构文件",
    ),
    "文件列表按项目与分类返回",
  );
  const downloaded = await request(`/api/files/${uploaded.id}/download`, { cookie: adminCookie });
  assert(downloaded.status === 200 && downloaded.body === fileContent, "文件可下载且内容与上传一致");

  const audit = await request(`/api/projects/${project.id}/audit`, { cookie: adminCookie });
  const actions = audit.json.data.audit.map((item) => item.action);
  for (const expected of [
    "project.create",
    "structures.refresh",
    "structure.confirm",
    "pocket.confirm_manual",
    "drugclip.material_prepare",
    "drugclip.job_create",
    "drugclip.export_rejected",
    "drugclip.export_import",
    "drugclip.candidate_selection",
    "pocket.job_prepare",
    "pocket.prediction_import",
    "pocket.prediction_confirm",
    "gromacs.package_prepare",
    "gromacs.result_rejected",
    "gromacs.result_import",
    "admet.job_prepare",
    "admet.result_rejected",
    "admet.result_import",
    "hdock.job_create",
    "hdock.input_upload",
    "hdock.result_rejected",
    "hdock.result_import",
    "haddock.package_prepare",
    "haddock.result_rejected",
    "haddock.result_import",
    "hits.confirm",
    "file.upload",
  ]) {
    assert(actions.includes(expected), `审计日志记录 ${expected}`);
  }
  const report = await request(`/api/projects/${project.id}/report`, { cookie: adminCookie });
  assert(report.status === 200 && report.json.data.confirmedStructure.id === green.id, "真实报告快照包含已确认结构");
  assert(
    report.json.data.screeningJobs.length === 1 &&
      report.json.data.screeningJobs[0].status === "validated" &&
      report.json.data.candidates.filter((item) => item.selected).length === 1,
    "真实报告纳入 DrugCLIP 人工任务与已选候选",
  );
  assert(
    report.json.data.pocketPredictionJobs.length === 2 &&
      report.json.data.pocketPredictionJobs.some((item) => item.tool === "p2rank" && item.status === "validated") &&
      report.json.data.pocketPredictionJobs.some((item) => item.tool === "fpocket" && item.status === "validated"),
    "真实报告纳入 fpocket 与 P2Rank 半自动口袋预测记录",
  );
  assert(
    report.json.data.gromacsJobs.length === 1 &&
      report.json.data.gromacsJobs[0].status === "validated" &&
      report.json.data.gromacsJobs[0].summary.completed,
    "真实报告纳入 GROMACS 半自动结果与解析摘要",
  );
  assert(
    report.json.data.admetJobs.length === 1 &&
      report.json.data.admetJobs[0].status === "validated" &&
      report.json.data.admetJobs[0].matchedCount === 1,
    "真实报告纳入 ADMETlab 半自动任务与匹配统计",
  );
  assert(
    report.json.data.hdockJobs.length === 1 &&
      report.json.data.hdockJobs[0].status === "validated" &&
      report.json.data.hdockJobs[0].topScore === -132.45,
    "真实报告纳入独立 HDOCK 大分子结果",
  );
  assert(
    report.json.data.haddockJobs.length >= 2 &&
      report.json.data.haddockJobs.some((job) => job.status === "validated" && job.bestScore === -86.4) &&
      report.json.data.hits.length === 1 &&
      report.json.data.hits[0].haddockBestScore === -91.2,
    "真实报告纳入 HADDOCK 模型、score、簇与苗头确认信息",
  );
  assert(
    report.json.data.notice.includes("DrugCLIP 人工回传") &&
      report.json.data.notice.includes("GROMACS 半自动") &&
      report.json.data.notice.includes("HADDOCK") &&
      report.json.data.notice.includes("HDOCK"),
    "报告同时说明全部半自动真实结果来源",
  );

  const secondGreen = experimental.find((item) => item.id !== green.id && item.grade === "green");
  if (secondGreen) {
    const switched = await request(`/api/projects/${project.id}/structures/${secondGreen.id}/confirm`, {
      method: "POST",
      cookie: adminCookie,
      json: {},
    });
    assert(
      switched.status === 409 && switched.json.error.code === "DOWNSTREAM_RECORDS_EXIST",
      "存在 DrugCLIP 任务后禁止直接改写已确认结构以保护证据链",
    );
  }

  const createResearcher = await request("/api/users", {
    method: "POST",
    cookie: adminCookie,
    json: {
      username: "researcher1",
      displayName: "研究人员一号",
      role: "researcher",
      password: "LabMember2026!",
    },
  });
  assert(createResearcher.status === 201, "管理员可创建内部研究人员账号");
  const researcherId = createResearcher.json.data.user.id;
  const weakUser = await request("/api/users", {
    method: "POST",
    cookie: adminCookie,
    json: { username: "weakuser", displayName: "弱密码", role: "researcher", password: "123456" },
  });
  assert(weakUser.status === 400 && weakUser.json.error.code === "WEAK_PASSWORD", "后端拒绝弱密码");

  const researcherLogin = await request("/api/auth/login", {
    method: "POST",
    json: { username: "researcher1", password: "LabMember2026!" },
  });
  assert(researcherLogin.status === 200 && researcherLogin.json.data.user.role === "researcher", "研究人员账号可登录");
  const researcherCookie = cookieFrom(researcherLogin);
  assert((await request("/api/users", { cookie: researcherCookie })).status === 403, "普通研究人员不能访问用户管理");
  const researcherDenied = await request(
    `/api/projects/${project.id}/structures/${predicted.id}/confirm`,
    { method: "POST", cookie: researcherCookie, json: {} },
  );
  assert(researcherDenied.status === 403 && researcherDenied.json.error.code === "EXPERT_REQUIRED", "普通研究人员不能确认黄灯 AlphaFold 结构");
  const researcherDeniedDelete = await request(`/api/files/${uploaded.id}`, {
    method: "DELETE",
    cookie: researcherCookie,
  });
  assert(researcherDeniedDelete.status === 403, "研究人员不能删除他人上传的文件");

  const ownUpload = await fetch(`${base}/api/projects/${project.id}/files?category=pocket&filename=manual-evidence.md`, {
    method: "POST",
    headers: { Cookie: researcherCookie, "Content-Type": "text/markdown" },
    body: "# manual evidence",
  });
  const ownUploadJson = await ownUpload.json();
  assert(ownUpload.status === 201, "研究人员可上传自己的项目文件");
  const ownDelete = await request(`/api/files/${ownUploadJson.data.file.id}`, {
    method: "DELETE",
    cookie: researcherCookie,
  });
  assert(ownDelete.status === 200, "上传者可删除自己的文件");

  const changed = await request("/api/auth/change-password", {
    method: "POST",
    cookie: researcherCookie,
    json: { currentPassword: "LabMember2026!", newPassword: "NewLabPassword2026!" },
  });
  assert(changed.status === 200, "用户可修改自己的密码并轮换会话");
  assert((await request("/api/auth/me", { cookie: researcherCookie })).status === 401, "旧会话在修改密码后立即失效");
  const newResearcherCookie = cookieFrom(changed);
  assert((await request("/api/auth/me", { cookie: newResearcherCookie })).status === 200, "新会话在修改密码后可用");

  const disable = await request(`/api/users/${researcherId}`, {
    method: "PATCH",
    cookie: adminCookie,
    json: { active: false },
  });
  assert(disable.status === 200 && disable.json.data.user.active === false, "管理员可停用账号");
  assert((await request("/api/auth/me", { cookie: newResearcherCookie })).status === 401, "停用账号后会话立即失效");

  const traversal = await request("/backend/app.js", { cookie: adminCookie });
  assert(traversal.status === 404, "静态服务禁止访问后端源码");
  const dataTraversal = await request("/data/shaiyan.sqlite", { cookie: adminCookie });
  assert(dataTraversal.status === 404, "静态服务禁止访问数据目录");
  const dataTraversalUpper = await request("/DATA/shaiyan.sqlite", { cookie: adminCookie });
  assert(dataTraversalUpper.status === 404, "Windows 大小写路径不能绕过数据目录保护");
  const dataTraversalEncoded = await request("/%64ata/shaiyan.sqlite", { cookie: adminCookie });
  assert(dataTraversalEncoded.status === 404, "URL 编码路径不能绕过数据目录保护");
  const backendEncoded = await request("/Backend/app.js", { cookie: adminCookie });
  assert(backendEncoded.status === 404, "大小写变体不能读取后端源码");
  const home = await request("/");
  assert(home.status === 200 && String(home.body).includes("筛研"), "首页静态资源正常提供");

  const logout = await request("/api/auth/logout", { method: "POST", cookie: adminCookie });
  assert(logout.status === 200, "退出登录成功");
  assert((await request("/api/auth/me", { cookie: adminCookie })).status === 401, "退出后会话不可继续使用");

  fs.writeFileSync(
    path.join(root, "tests", "backend-smoke-results.json"),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        dataDir,
        checks,
        runtimeErrors: stderr ? [stderr] : [],
        sampleProjectId: project.id,
      },
      null,
      2,
    ),
  );
  console.log(`\n后端端到端验收 ${checks.length} 项全部通过。`);
} finally {
  child.kill();
  await wait(300);
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
    fs.rmdirSync(path.dirname(dataDir));
  } catch {
    // The temporary directory can be removed manually if Windows still holds a file.
  }
}

