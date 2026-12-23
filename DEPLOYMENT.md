# 部署说明

## 先选最简单的方式

| 使用场景 | 推荐方式 | 是否需要登录 |
| --- | --- | --- |
| 只在自己电脑运行 | `npm start` | 默认不需要 |
| 同一局域网多人使用 | 一台常开电脑运行 Node | 默认不需要 |
| 所有人通过公网网址使用 | GitHub + Render Web Service | 默认不需要 |
| 长期保存正式科研数据 | 云服务器或 Render Persistent Disk + HTTPS | 建议账号模式 |

GitHub Pages 不能运行 Node 后端和 SQLite，不能作为完整应用的部署目标。

## 方式一：GitHub + Render（所有人可打开）

1. 按根目录 `README.md` 的说明，把仓库文件上传到 GitHub。
2. 登录 <https://render.com/>。
3. 选择 **New → Blueprint**，连接该 GitHub 仓库。
4. Render 会自动读取 `render.yaml`，确认服务名称后点击部署。
5. 等待状态变成 **Live**，复制 Render 给出的 HTTPS 地址。
6. 把该地址发给任何人，打开后直接进入工作台，不会出现登录页。

`render.yaml` 已设置：

```text
SHAIYAN_PUBLIC_ACCESS=1
SHAIYAN_DATA_DIR=/tmp/pharmacyagent-data
```

免费实例的限制：

- 一段时间无人访问后会自动休眠，再次打开需要等待唤醒；
- `/tmp` 不是持久磁盘，重启、重新部署后项目和上传文件可能清空；
- 所有公开访问者共享同一套项目与文件。

如果只是对外展示或试用，这些限制可以接受。需要长期保存数据时，在 Render 添加 Persistent Disk，例如挂载到 `/var/data`，然后把环境变量改为：

```text
SHAIYAN_DATA_DIR=/var/data
```

也可以使用 Railway、Koyeb 等平台。根目录已有 `Procfile` 和 `Dockerfile`，启动命令均为：

```bash
node site/server.js
```

## 方式二：自己的 Windows 或 Linux 电脑

要求 Node.js 24 或更新版本。

### Windows 局域网

管理员 PowerShell：

```powershell
cd D:\Pharmacyagent
$env:HOST = "0.0.0.0"
$env:PORT = "4173"
$env:SHAIYAN_PUBLIC_ACCESS = "1"
node site/server.js
```

放行防火墙：

```powershell
New-NetFirewallRule -DisplayName "Pharmacyagent 4173" -Direction Inbound -Protocol TCP -LocalPort 4173 -Action Allow
```

用 `ipconfig` 找到服务器 IPv4，例如 `192.168.1.50`。同一局域网的用户打开：

```text
http://192.168.1.50:4173
```

### Linux 服务器

```bash
cd /opt/Pharmacyagent
HOST=0.0.0.0 PORT=4173 SHAIYAN_PUBLIC_ACCESS=1 node site/server.js
```

如启用防火墙：

```bash
sudo ufw allow 4173/tcp
```

其他设备打开 `http://服务器IP:4173`。只在可信局域网使用这种方式，不要把 4173 直接映射到公网。

## 方式三：Docker Compose

要求安装 Docker 和 Docker Compose：

```bash
docker compose up -d --build
```

默认公开免登录，访问 `http://服务器IP:4173`。运行数据保存在命名卷 `shaiyan_data`，停止服务：

```bash
docker compose down
```

不要执行 `docker compose down -v`，否则会删除数据卷。

## 公网 HTTPS 部署的安全建议

公开免登录适合试用和展示。如果要处理未发表数据或真实课题项目，建议：

1. 使用账号模式：

```text
SHAIYAN_PUBLIC_ACCESS=0
```

2. 用 Caddy 或 Nginx 配置 HTTPS，Node 只监听 `127.0.0.1:4173`。
3. 设置：

```text
SHAIYAN_SECURE_COOKIE=1
```

Caddy 示例：

```caddyfile
shaiyan.example.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:4173
}
```

4. 防火墙只开放 80 和 443，不开放 4173、数据库或 `site/data/`。
5. 定期备份整个 `site/data/` 或 Docker 数据卷。

## 公开模式做了什么保护

- 不生成初始管理员密码文件；
- 不显示登录页，访问者自动成为公开访客；
- 后端关闭 `/api/users`、登录、修改密码接口；
- 后端禁止匿名删除项目文件；
- 静态服务仍禁止访问 `backend/` 与 `data/`；
- 不会自动登录 DrugCLIP、HADDOCK、ADMETlab 等第三方网站，也不会伪造科研结果。

公开模式下所有访问者仍可新建项目、上传文件、确认结构和记录结果，并共享同一套数据库。不要把敏感资料放在公开模式网站中。
