# Pharmacyagent · 筛研

面向药学生物医学科研人员的虚拟筛选工作台。后端使用 Node.js 24 原生模块、SQLite 和本地文件存储，无需安装 npm 依赖。

当前版本默认启用**公开免登录模式**：任何人打开网址即可直接使用，不再显示初始登录页，也不会生成初始管理员密码。公开模式会关闭用户管理、登录、改密码和匿名删除文件接口。

## 当前主流程

```text
确认 PDB 结构
→ DrugCLIP 初筛
→ HADDOCK 小分子对接
→ 按最佳 HADDOCK score 排序并人工确认 1–3 个苗头
→ GROMACS 分子动力学模拟
→ ADMETlab 3.0 评价
→ 研究报告
```

- UniProt、RCSB PDB、AlphaFold DB：公开 API 直连。
- DrugCLIP、fpocket/P2Rank、HADDOCK、HDOCK、GROMACS、ADMETlab：半自动人工桥接。
- 网站不会自动登录第三方网站、保存第三方密码、调用私有接口或生成假科研结果。
- fpocket/P2Rank 是可选口袋工具；HDOCK 是独立大分子路线。

## 上传到 GitHub

在 GitHub 仓库页面点击 **Add files → Upload files**：

1. 解压 `Pharmacyagent-github-upload.zip`。
2. 打开其中的 `Pharmacyagent` 文件夹。
3. 把里面的全部文件和文件夹一起拖到 GitHub 上传区域。
4. 确认 `.github`、`.gitignore`、`site`、`tests`、`render.yaml`、`Dockerfile` 都在上传列表。
5. 点击 **Commit changes**。

仓库只保存程序源码。`site/data/` 已被 `.gitignore` 排除，不会上传数据库、账号、上传文件或会话。

## 发布成所有人可访问的网址

GitHub Pages 只能运行静态网页，不能运行本项目的 Node 后端、SQLite 和文件存储，因此不要用 GitHub Pages 部署本项目。

推荐用 Render 免费 Web Service 自动发布：

1. 先把文件上传到 GitHub 仓库。
2. 登录 <https://render.com/>，选择 **New → Blueprint**。
3. 连接刚才的 GitHub 仓库，Render 会识别根目录的 `render.yaml`。
4. 点击 **Apply / Deploy**。
5. 等待部署完成，Render 会给出一个 `https://...onrender.com` 公开网址，所有人打开即可使用。

也可以选择 Railway、Koyeb 或自己的服务器。它们都应根据 `package.json` 或 `Procfile` 运行：

```bash
node site/server.js
```

完整步骤见 [DEPLOYMENT.md](DEPLOYMENT.md)。

> Render 免费实例会休眠，`/tmp` 数据也不是持久磁盘；服务重启或重新部署后项目和上传文件可能清空。需要长期保存科研数据时，请添加 Persistent Disk 并设置 `SHAIYAN_DATA_DIR`。

## 本地启动

要求 Node.js 24 或更新版本。

Windows 双击 `OPEN-WINDOWS.cmd`；Linux / macOS 执行：

```bash
bash START-LINUX-MAC.sh
```

也可以执行：

```bash
npm start
```

打开 `http://127.0.0.1:4173`，会直接进入工作台，不需要登录。

## 切回内部账号登录模式

公开模式适合展示、试用和协作体验。如果以后需要账号、角色、用户管理和文件删除权限，可在启动前设置：

```powershell
$env:SHAIYAN_PUBLIC_ACCESS = "0"
node site/server.js
```

Linux / macOS：

```bash
SHAIYAN_PUBLIC_ACCESS=0 node site/server.js
```

首次以内部模式启动后会生成：

```text
site/data/bootstrap-admin.txt
```

管理员用户名为 `admin`，密码在新生成的文本文件中。

## 自动验收

离线验收不需要外网：

```bash
npm test
```

联网端到端验收需要能够访问 UniProt、RCSB PDB 和 AlphaFold：

```bash
npm run test:online
```

GitHub Actions 的 `Offline tests` 工作流会在推送后自动运行公开模式、内部账号模式、导出解析器以及口袋/GROMACS/ADMET/HADDOCK/HDOCK 解析测试。

## Docker 启动

```bash
docker compose up -d --build
```

打开 `http://localhost:4173`。数据保存在命名卷 `shaiyan_data` 中；停止时使用：

```bash
docker compose down
```

不要使用 `docker compose down -v`，除非确定要删除全部数据。

## 目录

```text
site/                    网站前端、后端与详细技术说明
tests/                   公开模式、内部模式、离线/联网与解析器测试
validation-sample/       软件验收用合成样例，不是科研结果
.github/workflows/       GitHub Actions 离线测试
render.yaml              Render 免费 Web Service 配置
Procfile                 Railway / Heroku 类平台启动声明
Dockerfile               Docker 镜像
docker-compose.yml       单机 Docker 配置
```

## 重要边界

公开免登录模式下，所有访问者共享同一套项目和上传文件，不能把访问权限当成身份认证。正式科研数据、未公开项目或敏感文件上线前，应改回 `SHAIYAN_PUBLIC_ACCESS=0`，并增加 HTTPS、账号权限和定期备份。

当前解析器已通过合成样本和接口测试，但尚未收到真实 DrugCLIP、ADMETlab、HADDOCK、HDOCK、GROMACS 导出样本。首次使用真实文件时应核对表头并补充字段映射。

`development-validation-draft-v1` 仅是 GROMACS Linux 流程验证草案，不是正式科研协议，正式使用前必须由课题组专家确认参数。
