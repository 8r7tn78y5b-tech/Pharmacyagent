# 筛研 · 公开免登录与内部账号双模式版

面向药学生物医学科研人员的虚拟筛选工作台。当前版本已经从浏览器演示原型升级为真实后端应用：

## 访问模式

默认启用公开免登录模式（`SHAIYAN_PUBLIC_ACCESS=1`）：

- 所有人打开网站直接进入工作台，不显示登录页；
- 不创建初始管理员密码文件；
- 自动以“公开访客”身份工作，可确认结构和执行主流程；
- 后端关闭用户管理、登录和修改密码接口；
- 后端禁止匿名删除项目文件。

公开模式所有访问者共享同一套项目和上传文件，适合展示或试用。正式科研使用前请设置 `SHAIYAN_PUBLIC_ACCESS=0`，恢复内部账号与角色模式。

- 可选的真实账号、角色、HttpOnly 会话与密码哈希；
- SQLite 数据库持久化；
- 本地文件存储、SHA-256 校验、下载与删除权限；
- 真实接入 UniProt REST、RCSB PDB Data API 与 AlphaFold DB；
- 真实项目、结构快照、人工口袋确认、审计与阶段报告；
- GenomeScreenDB 通过 DrugCLIP 官网采用半自动人工桥接：系统准备真实结构材料、记录任务、回传校验、解析并选择候选；不保存 DrugCLIP 账号，不调用其私有接口；
- 自动口袋预测同时支持 fpocket 与 P2Rank 半自动人工桥接：系统准备 PDB、解析真实工具输出并由研究人员确认；
- GROMACS 采用标准半自动人工桥接：系统生成输入包、检查/运行/分析脚本，研究人员在课题组 Linux 计算器运行并回传 `.log/.xvg`，后端解析与绘图；
- ADMETlab 3.0、HADDOCK 与 HDOCK 采用半自动人工桥接：系统负责材料、记录、回传校验、解析和报告，外部官网/服务器由研究人员自行登录操作；不生成演示数值。

## 当前主流程（已确认）

```text
确认 PDB 结构
→ DrugCLIP 初筛
→ HADDOCK 小分子对接
→ 按最佳 HADDOCK score 排序并人工确认 1–3 个苗头
→ GROMACS 模拟苗头
→ ADMETlab 评价苗头
→ 研究报告
```

- fpocket/P2Rank 不再是 DrugCLIP 前置步骤，只保留为“可选口袋工具”；
- HDOCK 保留为“独立大分子路线”，不参与普通小分子排名；
- 未确认苗头前，后端拒绝创建 GROMACS / ADMET 任务；
- 苗头一旦存在下游 GROMACS/ADMET 任务，不能直接改写苗头名单。

## 运行要求

- Windows、Linux 或 macOS；
- Node.js 24 或更新版本（使用内置 `node:sqlite`，无需 npm 安装依赖）；
- 运行环境可以访问 UniProt、RCSB PDB 与 AlphaFold DB 官方 API。

## 启动

Windows 可以直接双击上一级目录的 `打开筛研.cmd`。脚本会检查服务是否已运行，必要时启动服务并打开浏览器；使用时保留弹出的命令行窗口。

也可以在 `outputs/site` 目录执行：

```powershell
node server.js
```

打开 `http://127.0.0.1:4173`。

## 内部账号模式（设置 `SHAIYAN_PUBLIC_ACCESS=0` 时）

第一次启动会在 `data/` 创建 SQLite 数据库和一个随机密码的管理员账号：

```text
username: admin
role: expert_admin
password: 见 data/bootstrap-admin.txt
```

请先打开 `data/bootstrap-admin.txt` 获取密码，登录后在右上角用户菜单中修改密码。确认管理员账号可正常使用后，可以删除该凭据文本；数据库中只保存 scrypt 密码哈希。

系统不开放公开注册。管理员登录后可在“用户管理”中创建研究人员或专家/管理员账号、调整角色、停用账号。

## 角色与权限

| 角色 | 权限 |
| --- | --- |
| 研究人员 `researcher` | 查看公开数据、创建项目、确认绿灯实验结构、记录人工口袋、上传文件、查看报告、修改自己的密码 |
| 专家/管理员 `expert_admin` | 包含研究人员权限；可确认黄灯/AlphaFold 预测结构；创建、调整与停用内部账号；删除任意项目文件 |

角色限制由后端 API 强制执行，不能通过隐藏界面按钮绕过。

## 数据与存储

运行数据位于 `outputs/site/data/`：

```text
data/
  shaiyan.sqlite          SQLite 数据库（WAL 模式）
  bootstrap-admin.txt     首次启动的随机管理员凭据
  uploads/                项目上传文件内容
```

数据库表：

- `users`：账号、角色、scrypt 哈希与启用状态；
- `sessions`：只保存会话令牌的 SHA-256 哈希；
- `projects`：项目、UniProt 靶点快照、结构确认与人工口袋记录；
- `structures`：真实公开结构候选快照；
- `files`：文件元数据、分类、大小、SHA-256 与上传人；
- `manual_screening_jobs`：DrugCLIP 人工任务、外部任务 ID、模型、Top-K、状态与原始导出哈希；
- `manual_screening_candidates`：从真实回传文件解析的化合物、SMILES、DrugCLIP score、Vina score、质量标记与最多 10 个后续候选选择；
- `pocket_prediction_jobs` / `pocket_predictions`：fpocket / P2Rank 半自动任务、原始输出哈希、口袋排名/指标/残基与确认来源；
- `gromacs_jobs`：候选、输入包、草案模板版本、Linux 回传归档、GROMACS 版本、阶段与解析曲线；
- `admet_jobs` / `admet_results`：候选 SMILES 输入、ADMETlab 结果文件、动态端点表与未匹配行；
- `hdock_jobs`：独立大分子任务、两个组分文件、回传评分与模型信息；
- `haddock_jobs` / `haddock_models`：每候选独立材料包、结果归档、模型 score 与簇；
- `project_hits`：人工确认的 1–3 个苗头、排序、最佳 HADDOCK score、操作人与时间；
- `audit_logs`：登录、项目、结构确认、口袋、文件与用户管理审计。

默认单个上传文件上限为 50 MB。文件存储为单机本地目录；不要在服务运行中直接修改 `data/` 内容。

## 真实公开数据接入

### 已连接

1. **UniProt REST**：按蛋白名称、基因、UniProt 或 PDB 编号检索公开靶点与物种。
2. **RCSB PDB Data API**：读取实验方法、分辨率、标题、链段、非聚合物实体等元数据；输入 4 位 PDB 编号时会反查关联 UniProt。
3. **AlphaFold DB API**：按 UniProt 编号读取预测模型条目与版本元数据，强制标记为黄灯，只允许专家/管理员确认。

结构候选会保存到项目的 `structures` 表。页面可手动刷新公开快照；真实 API 请求带超时、缓存和错误提示，不会用假数据兜底。

### GenomeScreenDB · DrugCLIP 半自动人工桥接

官方入口为 `https://drugclip.com/index`，对应 Drug The Whole Genome 数据库。该平台当前没有公开的无登录 API；因此本系统采用人工桥接，而不是保存用户密码或调用未公开的 `/api/vadmin/*` 私有接口：

1. 后端根据已确认结构和人工口袋记录，下载真实 PDB 文件并生成 DrugCLIP 提交清单 JSON；
2. 研究人员自行在 DrugCLIP 官网登录、上传材料并提交 Drug The Whole Genome 任务；
3. 研究人员回本系统填写外部任务 ID、任务名称、筛选模型与 Top-K；
4. 研究人员上传自己在官网下载的结果文件，支持 CSV、TSV、JSON、XLSX，或包含这些文件的 ZIP；
5. 后端保存原始文件与 SHA-256，识别 SMILES、DrugCLIP score（similarity）与 Vina score，校验必需列并标记异常行；
6. 有效候选进入复核，全项目最多选择 10 个进入后续流程，选择结果写入审计和报告。

相关 API：

- `POST /api/projects/:id/screening/drugclip/material`
- `GET|POST /api/projects/:id/screening/jobs`
- `PATCH /api/projects/:id/screening/jobs/:job_id`
- `POST /api/projects/:id/screening/jobs/:job_id/export?filename=...`
- `GET /api/projects/:id/screening/jobs/:job_id/candidates`
- `PATCH /api/projects/:id/screening/candidates/:candidate_id/selection`
- `GET /api/projects/:id/candidates`

系统不会自动登录、复用 Cookie、保存 DrugCLIP 密码或绕过付费/账号限制。研究人员仍需遵守 DrugCLIP 自身的账号与使用条款。

### 自动口袋预测 · fpocket / P2Rank 半自动

系统不会在当前 Windows 电脑直接运行口袋预测，而是提供统一真实桥接：

1. 后端从原始结构数据库下载已确认结构 PDB/CIF，创建 fpocket 或 P2Rank 任务；
2. 研究人员在课题组工具环境或 Linux 上运行所选工具；
3. 回传 ZIP、TAR.GZ、CSV 或 TXT 等真实输出；
4. P2Rank 解析 `*_predictions.csv` 的 rank、score、probability、center、residue_ids；
5. fpocket 解析 `*_info.txt` 中的 Pocket、Score、Druggability Score、volume 与中心坐标；
6. 后端保存原始输出与 SHA-256，展示预测口袋；
7. 研究人员确认某个预测口袋后，项目保存 `p2rank` / `fpocket` 来源、残基、依据和确认人；
8. 人工口袋表单继续保留，适合没有运行工具或专家另行指定的情况。

相关 API：

- `GET|POST /api/projects/:id/pocket-prediction/jobs`
- `POST /api/projects/:id/pocket-prediction/jobs/:job_id/upload?filename=...`
- `GET /api/projects/:id/pocket-prediction/jobs/:job_id/pockets`
- `POST /api/projects/:id/pocket-prediction/pockets/:pocket_id/confirm`

### GROMACS · Linux 标准半自动验证

当前 Windows 电脑只用于网站设计与数据管理，不运行真实 GROMACS。标准半自动流程：

1. 从已回传 DrugCLIP 并选入后续流程的有效候选选择一个；
2. 后端生成 ZIP 输入包，包括真实结构、候选 CSV、manifest、草案 MDP、`check_gromacs.sh`、`run_gromacs.sh`、`analyze_gromacs.sh` 与 Linux README；
3. 研究人员把输入包复制到课题组 Linux 计算器；
4. 使用课题组验证过的配体拓扑流程准备 `prepared/system.gro` 与 `prepared/topol.top`；
5. 在 Linux 运行脚本，打包 `.log`、`.xvg` 等结果文件回传 ZIP/TAR.GZ/TAR；
6. 后端识别 GROMACS 版本、能量最小化/NVT/NPT/生产阶段、RMSD、RMSF、回旋半径、氢键等标准 XVG 数据并绘图；
7. 原始结果归档与 SHA-256 保存到项目文件与数据库。

**重要：** `development-validation-draft-v1` 是 Linux 流程验证草案，不是最终科研协议。正式使用前必须由课题组专家确认力场、配体拓扑、溶剂、离子、限制、模拟时长、重复次数和分析方法。首次 Linux 验证不需要上传大体积 `.xtc/.trr` 轨迹。

相关 API：

- `GET|POST /api/projects/:id/gromacs/jobs`
- `POST /api/projects/:id/gromacs/jobs/:job_id/result?filename=...`

### ADMETlab 3.0 · 半自动

1. 网站从 DrugCLIP 已选入后续流程的有效候选中生成 `admetlab3_input.csv`；
2. 研究人员自行打开 ADMETlab 3.0 官网，上传/粘贴候选并运行；
3. 下载结果后回传；
4. 后端识别 SMILES/编号列，动态保留全部端点列；
5. 按化合物编号或 SMILES 与已选候选匹配，未匹配行保留并标记；
6. 原始输入/输出文件、SHA-256、匹配统计与端点 JSON 保存到项目。

API：

- `GET|POST /api/projects/:id/admet/jobs`
- `POST /api/projects/:id/admet/jobs/:job_id/result?filename=...`
- `GET /api/projects/:id/admet/jobs/:job_id/results`

### HADDOCK · 每候选独立半自动

1. 选择一个 DrugCLIP 已选有效候选；
2. 后端准备 ZIP：真实蛋白结构、候选 SMILES、口袋约束说明、manifest 与人工提交清单；
3. 研究人员按公共 HADDOCK 当前版本要求人工准备并逐个提交；
4. 回传 ZIP/TAR.GZ/TAR 结果归档；
5. 后端解析包含 model/score/cluster 的评分表，或从模型/文本读取 `HADDOCK score` 与 cluster 信息；
6. 模型按 score 展示；HADDOCK score 仅用于同靶点、同口袋、同参数模型合理性比较，不代表真实亲和力。

材料包不声称已通过官方输入格式验证，以公共服务器当前版本要求为准。

API：

- `GET|POST /api/projects/:id/haddock/jobs`
- `POST /api/projects/:id/haddock/jobs/:job_id/result?filename=...`
- `GET /api/projects/:id/haddock/jobs/:job_id/models`

### HDOCK · 独立大分子半自动

1. 建立蛋白质–蛋白质、蛋白质–DNA 或蛋白质–RNA 独立记录；
2. 分别上传组分 A 与组分 B 结构文件；
3. 研究人员自行到公共 HDOCK 提交；
4. 回传 ZIP/TAR.GZ/TAR，包含 model 与 score 评分表，可同时包含 PDB/CIF；
5. 后端解析模型、HDOCK score、confidence、RMSD 与结构文件列表；
6. HDOCK 路线不与 DrugCLIP、ADMET 或 HADDOCK 小分子分数比较。

API：

- `GET|POST /api/projects/:id/hdock/jobs`
- `POST /api/projects/:id/hdock/jobs/:job_id/input?slot=a|b&filename=...`
- `POST /api/projects/:id/hdock/jobs/:job_id/result?filename=...`

### 明确未接入

当前首版规划的 9 个数据/计算模块均已接入为“公开直连”或“半自动人工桥接”，没有完全未接入的模块。系统不会自动登录外部服务或调用未公开接口；真实结果必须来自研究人员在外部工具/官网/Linux 上运行并上传的真实文件。

## 当前已实现页面

- 登录与退出；
- 项目总览；
- 新建项目与真实 UniProt/PDB 搜索；
- 真实结构候选、来源链接、元数据与确认；
- 人工口袋记录与确认人/时间；
- fpocket / P2Rank 半自动口袋预测、输出解析与预测口袋确认；
- DrugCLIP 输入材料准备、人工任务记录、结果回传、多格式解析、质量标记与最多 10 个候选选择；
- GROMACS 半自动输入包生成、Linux 结果回传、日志/XVG 解析与真实数据绘图；
- ADMETlab SMILES 导出、结果回传、动态端点合并与未匹配行提示；
- HADDOCK 每候选独立材料包、模型 score/簇解析；
- HDOCK 独立大分子任务、双组分组分文件、评分表解析；
- 项目文件上传、列表、下载与删除；
- 真实证据报告、打印/PDF 与 JSON 快照；
- 数据源与计算边界；
- 用户管理；
- 修改密码；
- 桌面端与移动端响应式界面。

旧版演示原型已从部署目录移出，保存在 `work/app.prototype.js` 与 `work/prototype-samples/`，不会出现在当前内部版页面中。

## 局域网部署

默认只监听 `127.0.0.1`。在可信课题组局域网中，可设置：

```powershell
$env:HOST = "0.0.0.0"
$env:PORT = "4173"
node server.js
```

其他电脑通过 `http://服务器IP:4173` 访问。

可用环境变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | 监听地址；局域网使用 `0.0.0.0` |
| `PORT` | `4173` | 服务端口 |
| `SHAIYAN_PUBLIC_ACCESS` | `1` | `1` 为公开免登录；`0` 为内部账号与角色模式 |
| `SHAIYAN_DATA_DIR` | `outputs/site/data` | SQLite 与上传文件目录 |
| `SHAIYAN_MAX_UPLOAD_BYTES` | `52428800` | 单文件大小上限 |
| `SHAIYAN_SESSION_DAYS` | `7` | 登录会话有效天数 |
| `SHAIYAN_SECURE_COOKIE` | `0` | HTTPS 部署时设为 `1` |
| `SHAIYAN_INTEGRATION_TIMEOUT_MS` | `12000` | 外部公开 API 超时 |
| `SHAIYAN_ADMIN_USER` / `SHAIYAN_ADMIN_PASSWORD` | 随机 | 仅首次初始化时指定管理员 |

正式跨网段或多人使用时，建议在前面放 Caddy、Nginx 等 HTTPS 反向代理，并设置 `SHAIYAN_SECURE_COOKIE=1`。当前 Node 服务本身不终止 TLS。

## 备份

当前为单机 SQLite + 本地文件存储。最简单可靠的方式是短暂停止服务后，完整复制 `data/` 目录：

```powershell
# 先停止正在运行的服务
Copy-Item -Recurse -Force data "backup\shaiyan-data-2026-12-19"
```

恢复时把备份目录还原为 `data/` 后重新启动。不要在写入期间只复制 `shaiyan.sqlite` 而忽略 WAL 文件。

## 验收

工作区中保留四组自动验收脚本：

- `work/backend-smoke.mjs`：132 项后端端到端验收；
- `work/live-browser-audit.mjs`：94 项真实浏览器验收，覆盖新主流程的结构、DrugCLIP、HADDOCK、苗头确认、GROMACS、ADMET 验证顺序，以及可选口袋、独立 HDOCK、报告、角色、移动端与可访问性；
- `work/spreadsheet-test.mjs`：5 项导出解析器测试，覆盖 CSV、JSON、ZIP 与 XLSX。
- `work/pocket-gromacs-parser-test.mjs`：10 项测试，覆盖 P2Rank、fpocket 与 GROMACS 日志/XVG 解析。
- `work/admet-hdock-haddock-parser-test.mjs`：8 项测试，覆盖 ADMETlab 动态端点、HDOCK 评分表与 HADDOCK 模型/簇解析。

对应结果：

- `work/backend-smoke-results.json`
- `work/live-browser-audit-results.json`

## 继续接入真实计算模块时

后续每接入一个模块，应至少实现并保存：

1. 数据版本、来源、许可与查询时间；
2. 输入参数与操作人；
3. 原始输出文件与 SHA-256；
4. 成功、部分、失败、超时与重试状态；
5. 真实结果解析器与报告快照；
6. 权限边界、审计记录和可复现信息。

在资源、接口与许可未确认前，不应移除上述 423 边界或恢复演示数值。
