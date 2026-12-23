import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const port = 4189;
const base = `http://127.0.0.1:${port}`;
const dataDir = path.join(root, ".test-data", `offline-${Date.now()}`);
fs.mkdirSync(dataDir, { recursive: true });

const checks = [];
function assert(condition, label) {
  if (!condition) throw new Error(`检查失败：${label}`);
  checks.push(label);
  console.log(`PASS  ${label}`);
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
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

async function waitForServer() {
  const started = Date.now();
  while (Date.now() - started < 15000) {
    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await wait(120);
  }
  throw new Error(`服务启动超时：${stdout}\n${stderr}`);
}

async function request(route, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.cookie) headers.Cookie = options.cookie;
  let body = options.body;
  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  }
  const response = await fetch(`${base}${route}`, {
    method: options.method || "GET",
    headers,
    body,
    redirect: "manual",
  });
  const contentType = response.headers.get("content-type") || "";
  const parsed = contentType.includes("application/json")
    ? await response.json()
    : await response.text();
  return {
    status: response.status,
    headers: response.headers,
    json: contentType.includes("application/json") ? parsed : null,
    body: parsed,
  };
}

function cookieFrom(response) {
  return (response.headers.get("set-cookie") || "").split(";")[0];
}

try {
  await waitForServer();

  const health = await request("/api/health");
  assert(health.status === 200 && health.json.data.database === "sqlite", "健康检查确认 SQLite 可用");
  assert(fs.existsSync(path.join(dataDir, "shaiyan.sqlite")), "首次启动真实创建 SQLite 数据库");

  const credentialsPath = path.join(dataDir, "bootstrap-admin.txt");
  const credentials = fs.readFileSync(credentialsPath, "utf8");
  const username = credentials.match(/用户名:\s*(.+)/)?.[1]?.trim();
  const password = credentials.match(/密码:\s*(.+)/)?.[1]?.trim();
  assert(username === "admin" && password?.length >= 16, "首次启动生成安全的随机管理员凭据");

  const login = await request("/api/auth/login", {
    method: "POST",
    json: { username, password },
  });
  assert(login.status === 200 && login.json.data.user.role === "expert_admin", "管理员账号可登录");
  assert(/HttpOnly/i.test(login.headers.get("set-cookie") || ""), "会话 Cookie 带 HttpOnly 属性");
  const adminCookie = cookieFrom(login);

  assert((await request("/api/auth/me", { cookie: adminCookie })).status === 200, "登录会话可恢复当前用户");
  assert((await request("/api/auth/me")).status === 401, "未登录不能访问受保护接口");

  for (const asset of ["/", "/styles.css", "/internal.css", "/app.js"]) {
    const response = await request(asset, { cookie: adminCookie });
    assert(response.status === 200, `静态资源可访问：${asset}`);
  }

  const integrations = await request("/api/integrations/status", { cookie: adminCookie });
  const statusMap = Object.fromEntries(
    integrations.json.data.integrations.map((item) => [item.key, item]),
  );
  assert(
    ["uniprot", "rcsb_pdb", "alphafold"].every((key) => statusMap[key].status === "connected"),
    "公开数据源状态声明为真实直连",
  );
  assert(
    ["genomescreendb", "pocket_prediction", "haddock", "hdock", "gromacs", "admetlab"].every(
      (key) => statusMap[key].status === "manual_bridge",
    ),
    "外部工具与计算模块保持半自动人工桥接边界",
  );

  const createResearcher = await request("/api/users", {
    method: "POST",
    cookie: adminCookie,
    json: {
      username: "offline_researcher",
      displayName: "离线测试研究员",
      role: "researcher",
      password: "OfflineLab2026!",
    },
  });
  assert(createResearcher.status === 201, "管理员可创建内部研究人员账号");

  const researcherLogin = await request("/api/auth/login", {
    method: "POST",
    json: { username: "offline_researcher", password: "OfflineLab2026!" },
  });
  assert(researcherLogin.status === 200, "研究人员账号可登录");
  const researcherCookie = cookieFrom(researcherLogin);
  assert((await request("/api/users", { cookie: researcherCookie })).status === 403, "研究人员不能访问用户管理");

  assert((await request("/backend/app.js", { cookie: adminCookie })).status === 404, "静态服务不暴露后端源码");
  assert((await request("/data/shaiyan.sqlite", { cookie: adminCookie })).status === 404, "静态服务不暴露数据目录");
  assert((await request("/%64ata/shaiyan.sqlite", { cookie: adminCookie })).status === 404, "编码路径不能绕过数据目录保护");

  const logout = await request("/api/auth/logout", { method: "POST", cookie: adminCookie });
  assert(logout.status === 200, "退出登录成功");
  assert((await request("/api/auth/me", { cookie: adminCookie })).status === 401, "退出后会话立即失效");

  console.log(`\n离线核心验收 ${checks.length} 项全部通过。`);
} finally {
  child.kill();
  await wait(500);
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
    fs.rmdirSync(path.dirname(dataDir));
  } catch {
    // The temporary directory can be removed manually if Windows still holds a file.
  }
}
