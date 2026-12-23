# 给接手 AI 的工程交接说明

## 目标

在当前电脑复现并运行“筛研”网站，然后向用户报告访问地址、公开免登录模式、离线自检结果和当前功能边界。

这是一个中文界面、零 npm 依赖的 Node.js 项目。先运行验证，不要先改代码。

## 第一步：运行离线验收

在压缩包解压后的根目录执行：

```bash
node --version
node tests/run-offline-tests.mjs
```

必须使用 Node.js 24 或更新版本。离线验收会使用临时数据目录，不会污染正式 `site/data/`。

预期结果：

- 公开免登录模式、内部账号模式、角色权限与数据边界测试全部通过；
- CSV/JSON/ZIP/XLSX 解析测试全部通过；
- P2Rank、fpocket、GROMACS 解析测试全部通过；
- ADMETlab、HDOCK、HADDOCK 解析测试全部通过。

## 第二步：启动网站

Windows：

```powershell
.\OPEN-WINDOWS.cmd
```

Linux / macOS：

```bash
bash START-LINUX-MAC.sh
```

等价命令：

```bash
cd site
node server.js
```

默认地址：`http://127.0.0.1:4173`

默认公开免登录模式首次启动会生成：

```text
site/data/shaiyan.sqlite
site/data/uploads/
```

打开 `http://127.0.0.1:4173` 后直接进入工作台，不会出现登录页，也不会生成 `bootstrap-admin.txt`。公开模式关闭用户管理、登录、改密码和匿名删除文件。

如需恢复内部账号模式，启动前设置 `SHAIYAN_PUBLIC_ACCESS=0`。此时才会生成 `site/data/bootstrap-admin.txt`。

## 第三步：按需运行联网端到端测试

仅在运行环境可以访问 UniProt、RCSB PDB、AlphaFold 官方 API 时执行：

```bash
node tests/backend-smoke.mjs
```

该测试使用临时目录和独立端口，不会修改正在使用的 `site/data/`。它覆盖公开数据检索、项目、结构确认、DrugCLIP 人工任务、HADDOCK、苗头确认、GROMACS、ADMETlab、可选口袋、独立 HDOCK、报告、账号角色与文件存储。

## 技术结构

```text
site/server.js                  Node 原生 HTTP 启动入口
site/backend/app.js             API、静态服务、权限、路由与业务规则
site/backend/database.js        node:sqlite 表结构、迁移与初始化
site/backend/security.js        密码哈希、会话与 Cookie
site/backend/integrations.js    UniProt / RCSB / AlphaFold 直连与边界状态
site/backend/spreadsheet.js     CSV/TSV/JSON/XLSX/ZIP 与 DrugCLIP 解析
site/backend/pocket-parser.js   P2Rank / fpocket 解析
site/backend/gromacs-parser.js  GROMACS log / XVG 解析
site/backend/module-parsers.js  ADMETlab / HADDOCK / HDOCK 解析
site/backend/archive.js         ZIP / TAR 打包与解包
site/app.js                     单页前端
site/internal.css               内部版样式
site/styles.css                 基础样式
```

数据持久化采用单机 SQLite + 本地文件。数据库默认使用 WAL 模式，上传文件使用 SHA-256 记录完整性。

## 必须保持的业务规则

1. 主流程固定为：PDB → DrugCLIP → HADDOCK → 人工确认 1–3 个苗头 → GROMACS → ADMETlab → 报告。
2. fpocket/P2Rank 是可选口袋工具，不能重新变成 DrugCLIP 的强制前置条件。
3. 只有 HADDOCK 结果已校验的候选才可被人工确认为苗头。
4. 未确认苗头前，后端必须拒绝创建 GROMACS 与 ADMET 任务；已有下游任务后不能直接改写苗头名单。
5. HDOCK 是独立大分子路线，不进入普通小分子排名。
6. DrugCLIP、ADMETlab、HADDOCK、HDOCK、GROMACS 都不得自动登录第三方网站、保存第三方密码、调用未公开私有接口或生成假科研结果。
7. 真实结果必须来自外部工具导出的文件，并保留原始文件、SHA-256、解析状态和错误提示。
8. 普通研究人员不能确认 AlphaFold 黄灯结构，也不能管理用户；这些限制由后端强制执行。
9. 不要删除或重置用户已有的 `site/data/`。迁移或备份时需完整保留 SQLite、WAL/SHM 与 uploads。
10. 不要将 `site/backend/` 或 `site/data/` 通过静态服务暴露出去。
11. 默认公开模式面向展示与试用。所有公开访问者共享同一套项目和文件；正式科研使用应设置 `SHAIYAN_PUBLIC_ACCESS=0`。

## 已知边界

- 当前解析器已由合成样本与端到端 API 测试覆盖，但还没有真实 DrugCLIP、ADMETlab、HADDOCK、HDOCK、GROMACS 导出样本。首次使用真实导出文件时，如列名不匹配，应按真实表头补充字段别名并增加回归样本。
- `development-validation-draft-v1` 只是 Linux 流程验证草案，不是正式科研协议。正式使用前必须由课题组专家确认力场、配体拓扑、溶剂、离子、限制、模拟时长、重复次数与分析方法。
- 默认仅监听 `127.0.0.1`。局域网共享时可设置 `HOST=0.0.0.0`；跨网段或正式多人使用前应配置 HTTPS 反向代理并设置 `SHAIYAN_SECURE_COOKIE=1`。
- 公开 API 可能因接收者网络、代理、限流或官方接口变化而失败。失败应如实提示，不能填入演示数值兜底。

## 完成复现后向用户报告

- 本机访问地址；
- Node.js 版本；
- 离线测试是否通过；
- 联网测试是否通过以及失败项；
- 当前是否为公开免登录模式；若切回内部模式，管理员凭据在哪里；
- 哪些模块是公开直连、哪些是半自动人工桥接；
- 是否保留或新建了 `site/data/`。
