import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const port = 4191;
const base = `http://127.0.0.1:${port}`;
const dataDir = path.join(root, ".test-data", `public-${Date.now()}`);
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
    SHAIYAN_PUBLIC_ACCESS: "1",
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
    json: contentType.includes("application/json") ? parsed : null,
    body: parsed,
  };
}

try {
  await waitForServer();

  const health = await request("/api/health");
  assert(
    health.status === 200 && health.json.data.publicMode === true,
    "公开模式健康检查返回 publicMode=true",
  );
  assert(
    !fs.existsSync(path.join(dataDir, "bootstrap-admin.txt")),
    "公开模式不生成初始管理员密码文件",
  );

  const me = await request("/api/auth/me");
  assert(
    me.status === 200 &&
      me.json.data.publicMode === true &&
      me.json.data.user.username === "public_guest" &&
      me.json.data.user.role === "expert_admin",
    "未登录访问自动成为公开访客",
  );

  const integrations = await request("/api/integrations/status");
  assert(integrations.status === 200, "公开访客无需登录即可读取模块状态");

  const users = await request("/api/users");
  assert(
    users.status === 403 && users.json.error.code === "PUBLIC_MODE_DISABLED",
    "公开模式关闭用户管理接口",
  );

  const login = await request("/api/auth/login", {
    method: "POST",
    json: { username: "admin", password: "not-a-real-password" },
  });
  assert(
    login.status === 403 && login.json.error.code === "PUBLIC_MODE_NO_LOGIN",
    "公开模式不提供登录入口",
  );

  const changePassword = await request("/api/auth/change-password", {
    method: "POST",
    json: { currentPassword: "x", newPassword: "PublicLab2026!" },
  });
  assert(
    changePassword.status === 403 &&
      changePassword.json.error.code === "PUBLIC_MODE_PASSWORD_DISABLED",
    "公开模式不开放账号密码修改",
  );

  const deleteFile = await request("/api/files/not-a-real-file", { method: "DELETE" });
  assert(
    deleteFile.status === 403 &&
      deleteFile.json.error.code === "PUBLIC_FILE_DELETE_DISABLED",
    "公开模式禁止匿名删除项目文件",
  );

  for (const asset of ["/", "/styles.css", "/internal.css", "/app.js"]) {
    assert((await request(asset)).status === 200, `公开访客可直接访问：${asset}`);
  }
  assert((await request("/backend/app.js")).status === 404, "公开模式仍隔离后端源码");
  assert((await request("/data/shaiyan.sqlite")).status === 404, "公开模式仍隔离数据库文件");

  console.log(`\n公开免登录验收 ${checks.length} 项全部通过。`);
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
