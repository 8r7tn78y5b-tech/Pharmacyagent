(() => {
  "use strict";

  const STAGE_META = {
    structure: { label: "待确认结构", chip: "chip-warning" },
    screening: { label: "待 DrugCLIP 初筛", chip: "chip-warning" },
    screening_review: { label: "待复核回传候选", chip: "chip-warning" },
    haddock: { label: "待 HADDOCK 回传", chip: "chip-warning" },
    hit_selection: { label: "待确认苗头", chip: "chip-warning" },
    gromacs: { label: "待 GROMACS 模拟", chip: "chip-warning" },
    admet: { label: "待 ADMETlab 评价", chip: "chip-warning" },
    complete: { label: "流程已完成", chip: "chip-success" },
  };

  const ROLE_LABELS = {
    researcher: "研究人员",
    expert_admin: "专家/管理员",
  };

  const AUDIT_LABELS = {
    "auth.login": "登录系统",
    "auth.logout": "退出登录",
    "auth.change_password": "修改密码",
    "user.create": "创建内部账号",
    "user.update": "更新账号权限",
    "project.create": "创建研究项目",
    "structures.fetch": "拉取真实结构候选",
    "structures.refresh": "刷新公开结构快照",
    "structure.confirm": "确认蛋白质结构",
    "pocket.confirm_manual": "保存人工口袋确认",
    "drugclip.material_prepare": "准备 DrugCLIP 输入材料",
    "drugclip.job_create": "记录 DrugCLIP 人工任务",
    "drugclip.job_update": "更新 DrugCLIP 人工任务",
    "drugclip.export_import": "导入 DrugCLIP 结果导出",
    "drugclip.export_rejected": "拒绝不合格 DrugCLIP 导出",
    "drugclip.candidate_selection": "选择 DrugCLIP 候选",
    "pocket.job_prepare": "准备半自动口袋预测",
    "pocket.prediction_import": "导入口袋预测输出",
    "pocket.prediction_rejected": "拒绝口袋预测输出",
    "pocket.prediction_confirm": "确认预测口袋",
    "gromacs.package_prepare": "生成 GROMACS 半自动输入包",
    "gromacs.result_import": "导入 GROMACS 结果",
    "gromacs.result_rejected": "拒绝 GROMACS 结果归档",
    "admet.job_prepare": "准备 ADMETlab 半自动任务",
    "admet.result_import": "导入 ADMETlab 结果",
    "admet.result_rejected": "拒绝 ADMETlab 结果",
    "hdock.job_create": "新建 HDOCK 大分子任务",
    "hdock.input_upload": "上传 HDOCK 组分文件",
    "hdock.result_import": "导入 HDOCK 结果",
    "hdock.result_rejected": "拒绝 HDOCK 结果归档",
    "haddock.package_prepare": "准备 HADDOCK 半自动材料",
    "haddock.result_import": "导入 HADDOCK 结果",
    "haddock.result_rejected": "拒绝 HADDOCK 结果归档",
    "hits.confirm": "确认苗头化合物",
    "file.upload": "上传项目文件",
    "file.delete": "删除项目文件",
  };

  const ICONS = {
    overview:
      '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    structure:
      '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4.3 7.7 7.7 4.4 7.7-4.4M12 12.1V21"/><circle cx="12" cy="7.5" r="1.5"/>',
    pocket:
      '<path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 7a5 5 0 1 0 5 5"/><circle cx="12" cy="12" r="1.2"/><path d="m16 4 1.2 2.8L20 8l-2.8 1.2L16 12l-1.2-2.8L12 8l2.8-1.2L16 4Z"/>',
    folder:
      '<path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
    layers:
      '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
    flask:
      '<path d="M9 3h6M10 3v5l-5.2 9.2A2 2 0 0 0 6.6 20h10.8a2 2 0 0 0 1.8-2.8L14 8V3"/><path d="M7.5 15h9"/>',
    link:
      '<path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.1-1.1"/>',
    users:
      '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 15a4.5 4.5 0 0 1 5.5 4.4"/>',
    shield:
      '<path d="M12 3 4.5 6v5.5c0 4.5 3.1 7.8 7.5 9.5 4.4-1.7 7.5-5 7.5-9.5V6L12 3Z"/><path d="m8.5 12 2.3 2.3 4.7-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    chevronRight: '<path d="m9 6 6 6-6 6"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    x: '<path d="m6 6 12 12M18 6 6 18"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.7 2.7L16.2 9"/>',
    alert:
      '<path d="M10.3 3.7 2.2 18a2 2 0 0 0 1.7 3h16.2a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
    logout:
      '<path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M14 8l4 4-4 4M18 12H9"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3M13 10l2 2"/>',
    refresh:
      '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M18.2 9A7 7 0 0 0 6.1 6.2L4 9M5.8 15A7 7 0 0 0 17.9 17.8L20 15"/>',
    external:
      '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 21h16"/>',
    trash:
      '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    globe:
      '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3Z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    server:
      '<rect x="4" y="4" width="16" height="6" rx="2"/><rect x="4" y="14" width="16" height="6" rx="2"/><path d="M8 7h.01M8 17h.01M12 7h5M12 17h5"/>',
    database:
      '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
  };

  function icon(name, size = 20, className = "") {
    const body = ICONS[name] || ICONS.info;
    return `<svg class="${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function brandMark() {
    return `<svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M14 25c0-8 7-14 16-14 7 0 13 2 18 7-7 1-13 5-17 11-3 5-4 11-1 18-9 0-16-6-16-14v-8Z" fill="#8FD0C4"/>
      <path d="M51 40c0 8-7 13-15 13-6 0-11-2-14-5 6-1 10-4 12-9 3-5 2-10 1-15 9 1 16 7 16 16Z" fill="#F1F4F0"/>
      <circle cx="38" cy="31" r="6" fill="#E5B45E"/>
      <circle cx="38" cy="31" r="2.2" fill="#17312E"/>
    </svg>`;
  }

  function formatDateTime(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
    return `${(value / 1024 / 1024).toFixed(1)} MB`;
  }

  function roleLabel(role) {
    return ROLE_LABELS[role] || role;
  }

  function integrationByKey(key) {
    return state.integrations.find((item) => item.key === key) || null;
  }

  class ApiClientError extends Error {
    constructor(status, code, message, details = null) {
      super(message);
      this.name = "ApiClientError";
      this.status = status;
      this.code = code;
      this.details = details;
    }
  }

  const state = {
    publicMode: false,
    user: null,
    projects: [],
    integrations: [],
    currentProject: null,
    currentFiles: [],
    currentAudit: [],
    currentJobs: [],
    screeningCandidates: null,
    currentPocketJobs: [],
    pocketPredictions: null,
    pocketPredictionsJob: null,
    currentGromacsJobs: [],
    activeGromacsJobId: null,
    projectCandidates: [],
    currentAdmetJobs: [],
    admetResults: null,
    activeAdmetJobId: null,
    currentHdockJobs: [],
    activeHdockJobId: null,
    currentHaddockJobs: [],
    activeHaddockJobId: null,
    haddockModels: null,
    currentHits: [],
    haddockRanking: [],
    hitSelection: [],
    structures: [],
    structureSource: null,
    report: null,
    users: [],
    route: { name: "overview" },
    routeToken: 0,
    ui: {
      sidebarOpen: false,
      projectMenuOpen: false,
      userMenuOpen: false,
      modal: null,
      modalData: null,
      modalBusy: false,
      modalError: "",
      loginLoading: false,
      loginError: "",
      loginUsername: "",
      loginPassword: "",
      selectedStructureId: null,
      structuresLoading: false,
      structuresError: "",
      selectedFileName: "",
      exportFileName: "",
      exportFile: null,
      pocketTool: "fpocket",
      pocketUploadFile: null,
      pocketUploadName: "",
      gromacsResultFile: null,
      gromacsResultName: "",
      gromacsForm: {
        candidateId: "",
        jobName: "",
        notes: "",
      },
      admetForm: {
        jobName: "",
        notes: "",
      },
      admetUploadFile: null,
      admetUploadName: "",
      hdockForm: {
        jobName: "",
        dockingMode: "protein-protein",
        componentAName: "",
        componentBName: "",
        externalJobId: "",
        notes: "",
      },
      hdockFile: null,
      hdockFileName: "",
      haddockForm: {
        candidateId: "",
        jobName: "",
        externalJobId: "",
        haddockVersion: "2.4",
        notes: "",
      },
      haddockResultFile: null,
      haddockResultName: "",
      screeningForm: {
        jobName: "",
        externalJobId: "",
        screeningModel: "",
        topK: "1000",
        notes: "",
      },
      newProject: {
        query: "",
        loading: false,
        error: "",
        mode: "",
        candidates: [],
        selectedIndex: -1,
        projectName: "",
      },
      newUser: {
        username: "",
        displayName: "",
        email: "",
        role: "researcher",
        password: "",
      },
      passwordForm: {
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      },
    },
  };

  async function api(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    let body;
    if (options.json !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.json);
    } else {
      body = options.body;
      if (options.contentType) headers["Content-Type"] = options.contentType;
    }
    let response;
    try {
      response = await fetch(`/api${path}`, {
        method: options.method || "GET",
        headers,
        body,
        credentials: "same-origin",
      });
    } catch {
      throw new ApiClientError(0, "NETWORK_ERROR", "无法连接本地后端服务，请确认服务仍在运行");
    }
    let payload = null;
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
    }
    if (!response.ok) {
      const error = payload?.error || {};
      const clientError = new ApiClientError(
        response.status,
        error.code || "REQUEST_FAILED",
        error.message || `请求失败（HTTP ${response.status}）`,
        error.details || null,
      );
      if (response.status === 401 && !options.skipAuthReload && !path.startsWith("/auth/login")) {
        state.user = null;
        closeModal();
        renderAuth();
      }
      throw clientError;
    }
    return payload?.data ?? payload;
  }

  function toast(message, tone = "info") {
    const root = document.getElementById("toastRoot");
    if (!root) return;
    const node = document.createElement("div");
    node.className = `toast ${tone === "error" ? "is-error" : tone === "success" ? "is-success" : ""}`;
    node.setAttribute("role", tone === "error" ? "alert" : "status");
    node.innerHTML = `${icon(tone === "error" ? "alert" : "checkCircle", 18)}<span></span>`;
    node.querySelector("span").textContent = message;
    root.appendChild(node);
    window.setTimeout(() => {
      node.classList.add("is-leaving");
      window.setTimeout(() => node.remove(), 220);
    }, 3600);
  }

  function closePopovers() {
    state.ui.projectMenuOpen = false;
    state.ui.userMenuOpen = false;
  }

  function openModal(type, data = null) {
    closePopovers();
    state.ui.sidebarOpen = false;
    state.ui.modal = type;
    state.ui.modalData = data;
    state.ui.modalBusy = false;
    state.ui.modalError = "";
    renderModal();
    document.body.classList.add("modal-open");
    requestAnimationFrame(() => {
      const root = document.getElementById("modalRoot");
      const focusTarget = root?.querySelector("input:not(.sr-only), select, textarea, button:not(:disabled)");
      focusTarget?.focus({ preventScroll: true });
    });
  }

  function closeModal() {
    state.ui.modal = null;
    state.ui.modalData = null;
    state.ui.modalBusy = false;
    state.ui.modalError = "";
    const root = document.getElementById("modalRoot");
    if (root) root.innerHTML = "";
    document.body.classList.remove("modal-open");
  }

  function renderModal() {
    const root = document.getElementById("modalRoot");
    if (!root) return;
    if (!state.ui.modal) {
      root.innerHTML = "";
      document.body.classList.remove("modal-open");
      return;
    }
    let content = "";
    if (state.ui.modal === "newProject") content = renderNewProjectModal();
    else if (state.ui.modal === "newUser") content = renderNewUserModal();
    else if (state.ui.modal === "changePassword") content = renderChangePasswordModal();
    else if (state.ui.modal === "confirmDeleteFile") content = renderConfirmDeleteFileModal();
    else if (state.ui.modal === "uploadScreeningExport") content = renderUploadScreeningExportModal();
    else if (state.ui.modal === "uploadPocketOutput") content = renderUploadPocketOutputModal();
    else if (state.ui.modal === "uploadGromacsResult") content = renderUploadGromacsResultModal();
    else if (state.ui.modal === "uploadAdmetResult") content = renderUploadAdmetResultModal();
    else if (state.ui.modal === "uploadHdockFile") content = renderUploadHdockFileModal();
    else if (state.ui.modal === "uploadHaddockResult") content = renderUploadHaddockResultModal();
    root.innerHTML = content ? `<div class="modal-backdrop" data-backdrop="true">${content}</div>` : "";
    document.body.classList.toggle("modal-open", Boolean(content));
  }

  function renderBoot(error = "") {
    const app = document.getElementById("app");
    if (!app) return;
    app.innerHTML = `<div class="boot-screen">
      <div class="boot-card">
        <span class="brand-mark">${brandMark()}</span>
        <h1>筛研内部版</h1>
        <p>${error ? "无法连接真实后端服务" : "正在连接真实后端并初始化工作台…"}</p>
        ${
          error
            ? `<div class="auth-error">${icon("alert", 17)}<span>${escapeHtml(error)}</span></div><button class="btn btn-primary btn-block" type="button" data-action="retry-boot">${icon("refresh", 17)} 重试连接</button>`
            : `<span class="boot-inline"><span class="spinner"></span> 初始化工作台</span>`
        }
      </div>
    </div>`;
  }

  function renderAuth() {
    closeModal();
    const app = document.getElementById("app");
    if (!app) return;
    document.title = "登录 · 筛研内部版";
    app.innerHTML = `<div class="auth-shell">
      <section class="auth-visual" aria-label="筛研内部研究平台说明">
        <div class="auth-brand">
          <span class="brand-mark">${brandMark()}</span>
          <span><strong>筛研</strong><small>课题组内部虚拟筛选工作台</small></span>
        </div>
        <div class="auth-visual-main">
          <p class="auth-visual-kicker">真实数据 · 真实身份 · 真实档案</p>
          <h1>从公开靶点开始，把每一步证据留在课题组自己的系统里。</h1>
          <p>账号、角色、项目、结构快照、人工确认记录与上传文件全部保存到内部后端。尚未接入的计算模块会明确停在边界，不会生成演示结果。</p>
          <div class="auth-proof">
            <div class="auth-proof-item"><strong>UniProt · RCSB · AlphaFold</strong><small>实时查询公开靶点、实验结构与预测模型元数据</small></div>
            <div class="auth-proof-item"><strong>SQLite + 文件存储</strong><small>项目、审计、账号与上传文件持久化</small></div>
            <div class="auth-proof-item"><strong>角色与审计</strong><small>研究人员与专家/管理员由后端强制区分</small></div>
          </div>
        </div>
        <div class="auth-visual-foot"><span>内部使用 · 不公开注册</span><span>未接入模块不会产生计算结果</span><span>本地数据目录由课题组控制</span></div>
      </section>
      <section class="auth-panel">
        <div class="auth-card">
          <div class="auth-card-head">
            <small>课题组内部访问</small>
            <h2>登录研究工作台</h2>
            <p>使用管理员创建的内部账号。首次部署的初始管理员凭据保存在数据目录的 <code>bootstrap-admin.txt</code>。</p>
          </div>
          <form class="auth-form" id="loginForm" novalidate>
            ${
              state.ui.loginError
                ? `<div class="auth-error" role="alert">${icon("alert", 17)}<span>${escapeHtml(state.ui.loginError)}</span></div>`
                : ""
            }
            <div class="field">
              <label for="loginUsername">用户名</label>
              <input id="loginUsername" type="text" value="${escapeHtml(state.ui.loginUsername)}" autocomplete="username" placeholder="请输入内部账号用户名" data-ui="loginUsername" ${state.ui.loginLoading ? "disabled" : ""} />
            </div>
            <div class="field">
              <label for="loginPassword">密码</label>
              <input id="loginPassword" type="password" value="${escapeHtml(state.ui.loginPassword)}" autocomplete="current-password" placeholder="请输入密码" data-ui="loginPassword" ${state.ui.loginLoading ? "disabled" : ""} />
            </div>
            <button class="btn btn-primary btn-lg btn-block" type="submit" ${state.ui.loginLoading ? "disabled" : ""}>
              ${state.ui.loginLoading ? '<span class="spinner"></span> 正在验证账号' : `${icon("shield", 17)} 登录内部工作台`}
            </button>
            <p class="auth-help">登录会话使用 HttpOnly Cookie；连续失败尝试会被暂时限制。项目编辑和登录行为都会写入审计记录。</p>
          </form>
          <div class="auth-security-note">${icon("lock", 17)}<span>本系统不公开注册账号。普通研究人员无法确认黄灯预测结构、管理用户或删除他人文件。</span></div>
        </div>
      </section>
    </div>`;
  }

  async function boot() {
    renderBoot();
    try {
      const data = await api("/auth/me", { skipAuthReload: true });
      state.publicMode = Boolean(data.publicMode);
      state.user = data.user;
      await handleRoute();
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        renderAuth();
      } else {
        renderBoot(error.message || "后端服务未响应");
      }
    }
  }

  function navigate(hash) {
    const target = hash.startsWith("#") ? hash : `#${hash}`;
    if (window.location.hash === target) {
      handleRoute();
    } else {
      window.location.hash = target;
    }
  }

  function parseRoute() {
    const raw = window.location.hash.replace(/^#\/?/, "");
    const parts = raw
      .split("/")
      .filter(Boolean)
      .map((part) => {
        try {
          return decodeURIComponent(part);
        } catch {
          return part;
        }
      });
    if (!parts.length) return { name: "overview" };
    if (parts[0] === "boundaries") return { name: "boundaries" };
    if (parts[0] === "users") return { name: "users" };
    if (parts[0] === "project" && parts[1]) {
      const page = ["home", "structure", "pocket", "screening", "admet", "haddock", "hits", "hdock", "gromacs", "files", "report"].includes(parts[2])
        ? parts[2]
        : "home";
      return { name: "project", projectId: parts[1], page };
    }
    return { name: "overview" };
  }

  function routeHash(projectId, page = "home") {
    return `#/project/${encodeURIComponent(projectId)}/${page}`;
  }

  function stageMeta(project) {
    return STAGE_META[project?.stage] || STAGE_META.structure;
  }

  function renderShell(content, activeNav = "") {
    const project = state.currentProject;
    const route = state.route;
    const isAdmin = state.user?.role === "expert_admin";
    const showAdminNavigation = isAdmin && !state.publicMode;
    const projectNav = project
      ? [
          ["home", "项目首页", "overview"],
          ["structure", "靶点与结构", "structure"],
          ["screening", "DrugCLIP 初筛", "globe"],
          ["haddock", "HADDOCK 小分子", "flask"],
          ["hits", "苗头化合物", "pocket"],
          ["gromacs", "GROMACS 模拟", "server"],
          ["admet", "ADMET 预测", "database"],
          ["files", "项目文件", "folder"],
          ["report", "研究报告", "file"],
        ]
      : [];
    const optionalProjectNav = project
      ? [
          ["pocket", "可选口袋工具", "pocket"],
          ["hdock", "HDOCK 独立路线", "link"],
        ]
      : [];
    const renderProjectLinks = (items) =>
      items
        .map(
          ([page, label, iconName]) => `<a class="nav-link ${sideActive(`project:${page}`) ? "is-active" : ""}" href="${currentProjectHash(page)}" data-nav-link>
            ${icon(iconName, 18)}<span class="nav-text">${label}</span>
          </a>`,
        )
        .join("");
    const workspaceNav = [
      ["overview", "项目总览", "overview", "#/overview"],
      ["boundaries", "数据源与边界", "layers", "#/boundaries"],
      ...(showAdminNavigation ? [["users", "用户管理", "users", "#/users"]] : []),
    ];
    const sideActive = (key) => activeNav === key;
    const currentProjectHash = (page) => (project ? routeHash(project.id, page) : "#/overview");
    const projectOptions = state.projects.length
      ? state.projects
          .map(
            (item) => `<button class="project-option ${item.id === project?.id ? "is-active" : ""}" type="button" data-action="switch-project" data-project-id="${escapeHtml(item.id)}">
              <span class="project-monogram">${escapeHtml((item.target.gene || item.target.name).slice(0, 2).toUpperCase())}</span>
              <span class="project-option-copy"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.code)} · ${escapeHtml(stageMeta(item).label)}</small></span>
              ${item.id === project?.id ? `<span class="project-option-mark">${icon("check", 16)}</span>` : ""}
            </button>`,
          )
          .join("")
      : `<div class="notice-item"><span><strong>还没有项目</strong><small>点击下方新建第一个真实项目。</small></span></div>`;

    return `<div class="app-shell">
      <aside class="sidebar ${state.ui.sidebarOpen ? "is-open" : ""}" aria-label="主导航">
        <a class="brand" href="#/overview" data-nav-link aria-label="筛研，返回项目总览">
          <span class="brand-mark">${brandMark()}</span>
          <span class="brand-copy"><strong>筛研</strong><small>${state.publicMode ? "公开虚拟筛选工作台" : "课题组内部工作台"}</small></span>
        </a>
        <button class="side-new-btn" type="button" data-action="open-new-project">${icon("plus", 18)} 新建真实项目</button>
        <nav class="side-nav" aria-label="工作台导航">
          <div class="nav-label">工作台</div>
          ${workspaceNav
            .map(
              ([key, label, iconName, href]) => `<a class="nav-link ${sideActive(key) ? "is-active" : ""}" href="${href}" data-nav-link>
                ${icon(iconName, 18)}<span class="nav-text">${label}</span>
              </a>`,
            )
            .join("")}
          ${
            project
              ? `<div class="nav-label">当前项目 <span>${escapeHtml(project.target.gene || project.target.accession)}</span></div>
                 ${renderProjectLinks(projectNav)}
                 <div class="nav-label">可选 / 独立路线</div>
                 ${renderProjectLinks(optionalProjectNav)}`
              : ""
          }
        </nav>
        <div class="sidebar-footer">
          <div class="snapshot-box sidebar-data-box">
            <span>${state.publicMode ? "公开共享数据" : "内部真实数据"}</span>
            <strong>SQLite + 本地文件</strong>
            <small>UniProt / RCSB / AlphaFold 实时接入</small>
          </div>
          <div class="sidebar-user">
            <span class="avatar" aria-hidden="true">${state.publicMode ? "公" : escapeHtml((state.user?.displayName || "U").slice(0, 2).toUpperCase())}</span>
            <span><strong>${escapeHtml(state.publicMode ? "公开访客" : state.user?.displayName || "")}</strong><small>${escapeHtml(state.publicMode ? "无需登录 · 打开即用" : `${roleLabel(state.user?.role)} · ${state.user?.username || ""}`)}</small></span>
          </div>
        </div>
      </aside>
      ${state.ui.sidebarOpen ? `<button class="sidebar-backdrop" type="button" data-action="close-sidebar" aria-label="关闭主导航"></button>` : ""}
      <div class="app-main">
        <header class="topbar">
          <div class="topbar-left">
            <button class="icon-btn mobile-menu" type="button" data-action="open-sidebar" aria-label="打开主导航">${icon("menu", 21)}</button>
            <div class="project-switch-wrap">
              <button class="project-switch" type="button" data-action="toggle-project-menu" aria-haspopup="menu" aria-expanded="${state.ui.projectMenuOpen}">
                <span class="project-monogram">${escapeHtml(((project?.target.gene || project?.target.accession || "SY").slice(0, 2)).toUpperCase())}</span>
                <span class="project-switch-copy"><small>当前项目</small><strong>${escapeHtml(project ? `${project.target.gene || project.target.accession} · ${project.name}` : "尚未选择项目")}</strong></span>
                ${icon("chevronDown", 16)}
              </button>
              ${state.ui.projectMenuOpen ? `<div class="popover" role="menu" aria-label="切换项目"><div class="popover-title">课题组项目</div>${projectOptions}<div class="menu-divider"></div><button class="menu-action" type="button" data-action="open-new-project">${icon("plus", 17)} 新建真实项目</button></div>` : ""}
            </div>
          </div>
          <div class="topbar-right">
            <span class="live-pill">真实后端在线</span>
            <span class="role-pill">${icon(state.publicMode ? "globe" : "shield", 14)} ${escapeHtml(state.publicMode ? "公开免登录" : roleLabel(state.user?.role))}</span>
            ${
              state.publicMode
                ? ""
                : `<div class="popover-wrap">
                    <button class="user-menu-btn" type="button" data-action="toggle-user-menu" aria-label="打开用户菜单" aria-haspopup="true" aria-expanded="${state.ui.userMenuOpen}">
                      <span class="avatar" aria-hidden="true">${escapeHtml((state.user?.displayName || "U").slice(0, 2).toUpperCase())}</span>${icon("chevronDown", 15)}
                    </button>
                    ${
                      state.ui.userMenuOpen
                        ? `<div class="popover is-right" role="menu" aria-label="用户菜单">
                            <div class="user-popover-name"><strong>${escapeHtml(state.user?.displayName)}</strong><small>${escapeHtml(state.user?.username)} · ${escapeHtml(roleLabel(state.user?.role))}</small></div>
                            <button class="menu-action" type="button" data-action="open-change-password">${icon("key", 17)} 修改密码</button>
                            <div class="menu-divider"></div>
                            <button class="menu-action is-danger" type="button" data-action="logout">${icon("logout", 17)} 退出登录</button>
                          </div>`
                        : ""
                    }
                  </div>`
            }
          </div>
        </header>
        <main class="page-content" id="mainContent" tabindex="-1">${content}</main>
      </div>
    </div>`;
  }

  function mountShell(content, activeNav) {
    const app = document.getElementById("app");
    if (!app) return;
    state.lastContent = content;
    state.lastActiveNav = activeNav;
    app.innerHTML = renderShell(content, activeNav);
    renderModal();
  }

  function rerenderCurrent() {
    if (!state.user) return;
    const scrollY = window.scrollY;
    mountShell(state.lastContent || renderLoading("正在刷新", ""), state.lastActiveNav || "");
    window.scrollTo(0, scrollY);
  }

  function renderLoading(title, description) {
    return `<div class="route-loading" role="status"><span class="loading-spinner"></span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(description || "")}</small></div>`;
  }

  function renderRouteError(error) {
    return `<div class="panel locked-state">
      <span class="locked-symbol is-danger">${icon("alert", 27)}</span>
      <h2>页面加载失败</h2>
      <p>${escapeHtml(error?.message || "无法读取后端数据")}</p>
      <button class="btn btn-primary" type="button" data-action="retry-route">${icon("refresh", 17)} 重新加载</button>
    </div>`;
  }

  function renderLockedState(title, description, buttonLabel, buttonAction, iconName = "lock") {
    return `<section class="panel locked-state">
      <span class="locked-symbol">${icon(iconName, 27)}</span>
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(description)}</p>
      ${buttonLabel ? `<button class="btn btn-primary" type="button" data-action="${buttonAction}">${escapeHtml(buttonLabel)}</button>` : ""}
    </section>`;
  }

  function auditDetailText(item) {
    const d = item.details || {};
    if (item.action === "project.create") return d.targetAccession ? `UniProt ${d.targetAccession}` : "";
    if (item.action === "structures.fetch" || item.action === "structures.refresh") {
      return d.candidateCount ? `${d.candidateCount} 个候选` : "";
    }
    if (item.action === "structure.confirm") return d.structureId ? `${d.structureId} · ${d.source || ""}` : "";
    if (item.action === "pocket.confirm_manual") return d.label || "";
    if (item.action === "drugclip.material_prepare") return d.structureId ? `${d.structureId} 输入材料` : "";
    if (item.action === "drugclip.job_create" || item.action === "drugclip.job_update") {
      return d.externalJobId || d.jobName || "";
    }
    if (item.action === "drugclip.export_import" || item.action === "drugclip.export_rejected") {
      return `${d.originalName || ""}${d.validRows !== undefined ? ` · ${d.validRows}/${d.totalRows} 行` : ""}`;
    }
    if (item.action === "drugclip.candidate_selection") {
      return `${d.externalCompoundId || ""} · ${d.selected ? "选入" : "取消"}`;
    }
    if (item.action === "file.upload" || item.action === "file.delete") return d.originalName || "";
    if (item.action === "user.create" || item.action === "user.update") {
      return d.username || roleLabel(d.role || "");
    }
    return "";
  }

  function renderAuditItems(audit, limit = 6) {
    if (!audit?.length) {
      return `<div class="audit-item"><span class="audit-dot"></span><div><strong>尚无审计记录</strong><small>真实操作会在完成后写入数据库。</small></div></div>`;
    }
    return audit
      .slice(0, limit)
      .map((item) => {
        const detail = auditDetailText(item);
        return `<div class="audit-item">
          <span class="audit-dot ${item.action.includes("delete") ? "is-coral" : item.action.includes("manual") ? "is-amber" : ""}"></span>
          <div><strong>${escapeHtml(AUDIT_LABELS[item.action] || item.action)}${detail ? ` · ${escapeHtml(detail)}` : ""}</strong><small>${formatDateTime(item.createdAt)} · ${escapeHtml(item.user?.displayName || "系统")}</small></div>
        </div>`;
      })
      .join("");
  }

  function renderSourceStrip() {
    const live = state.integrations.filter((item) => item.status === "connected").slice(0, 3);
    const manual = state.integrations.filter((item) => item.status === "manual_bridge");
    const blocked = state.integrations.filter((item) => item.status === "not_configured");
    return `<div class="source-strip" aria-label="真实数据源状态">
      ${live
        .map(
          (item) => `<div class="source-tile"><span class="source-tile-icon">${icon(item.key === "uniprot" ? "globe" : item.key === "rcsb_pdb" ? "structure" : "layers", 17)}</span><span><strong>${escapeHtml(item.name)} · 已连接</strong><small>${escapeHtml(item.description)}</small></span></div>`,
        )
        .join("")}
      <div class="source-tile is-manual"><span class="source-tile-icon">${icon("globe", 17)}</span><span><strong>${manual.length} 个模块半自动可用 · ${blocked.length} 个仍未接入</strong><small>DrugCLIP 初筛、fpocket/P2Rank 口袋预测与 GROMACS 采用真实结果人工桥接。</small></span></div>
    </div>`;
  }

  function renderOverview() {
    const projects = state.projects;
    const structureCount = projects.filter((item) => item.structure.id).length;
    const pocketCount = projects.filter((item) => item.pocket.confirmedAt).length;
    const fileCount = projects.reduce((sum, item) => sum + (item.fileCount || 0), 0);
    const cards = projects
      .map((project) => {
        const meta = stageMeta(project);
        return `<article class="project-card">
          <div class="project-card-top"><span class="project-card-code">${escapeHtml(project.code)}</span><span class="chip ${meta.chip}">${escapeHtml(meta.label)}</span></div>
          <h3>${escapeHtml(project.name)}</h3>
          <p class="project-card-target">${escapeHtml(project.target.name)}${project.target.gene ? ` · ${escapeHtml(project.target.gene)}` : ""}<br/>${escapeHtml(project.target.organism)} · UniProt ${escapeHtml(project.target.accession)}</p>
          <div class="project-card-facts">
            <span>${icon("structure", 13)} ${project.structure.id ? `结构 ${escapeHtml(project.structure.id)}` : "结构待确认"}</span>
            <span>${icon("flask", 13)} ${project.workflow?.hits ? `苗头 ${project.workflow.hits} 个` : project.workflow?.haddockValidated ? "待确认苗头" : project.screening?.selectedCandidates ? "HADDOCK 待回传" : project.screening?.validatedJobs ? "待选候选" : "DrugCLIP 待初筛"}</span>
            <span>${icon("folder", 13)} ${project.fileCount || 0} 个文件</span>
          </div>
          <div class="project-card-foot"><small>创建人 ${escapeHtml(project.createdBy.displayName)}<br/>${formatDateTime(project.updatedAt)} 更新</small><a class="btn btn-secondary btn-sm" href="${routeHash(project.id, "home")}" data-nav-link>打开项目 ${icon("arrowRight", 15)}</a></div>
        </article>`;
      })
      .join("");
    return `<div class="view-enter">
      <div class="page-head">
        <div class="page-head-copy"><p class="page-kicker">课题组内部工作台</p><h1>项目、结构与证据都保存在自己的后端</h1><p>公开靶点和实验结构实时获取；尚未确认资源的计算模块明确停在边界，不生成演示候选、评分或模拟结果。</p></div>
        <div class="page-actions"><button class="btn btn-primary" type="button" data-action="open-new-project">${icon("plus", 17)} 新建真实项目</button></div>
      </div>
      <div class="live-stat-grid">
        <div class="live-stat"><small>真实项目</small><strong class="num">${projects.length}</strong></div>
        <div class="live-stat"><small>已确认结构</small><strong class="num">${structureCount}</strong></div>
        <div class="live-stat"><small>人工口袋记录</small><strong class="num">${pocketCount}</strong></div>
        <div class="live-stat"><small>已上传文件</small><strong class="num">${fileCount}</strong></div>
      </div>
      ${renderSourceStrip()}
      <div class="section-title-row"><div><h2>课题组项目</h2><p>数据来自 SQLite；点击项目继续结构确认与证据整理</p></div><a class="link" href="#/boundaries" data-nav-link>查看全部真实状态边界 ${icon("chevronRight", 15)}</a></div>
      ${
        projects.length
          ? `<div class="project-grid">${cards}</div>`
          : `<section class="panel locked-state"><span class="locked-symbol is-pine">${icon("database", 27)}</span><h2>数据库中还没有研究项目</h2><p>从一个真实的 UniProt 编号、蛋白名称或 PDB 编号开始。创建后系统会请求官方数据源并保存结构候选快照。</p><button class="btn btn-primary" type="button" data-action="open-new-project">${icon("plus", 17)} 创建第一个项目</button></section>`
      }
    </div>`;
  }

  function projectDecision(project) {
    const workflow = project.workflow || {};
    if (!project.structure.id) {
      return {
        title: "核对并确认真实的蛋白质结构候选",
        description: "确认结构后直接进入 DrugCLIP 初筛；不再要求先运行 fpocket/P2Rank。",
        label: "查看结构候选",
        action: "navigate-to",
        hash: routeHash(project.id, "structure"),
      };
    }
    if (!project.screening.validatedJobs) {
      return {
        title: "用 DrugCLIP 完成 GenomeScreenDB 初筛",
        description: "结构已确认。准备 PDB，研究人员自行登录 DrugCLIP 官网运行 Drug The Whole Genome 并回传导出文件。",
        label: "进入 DrugCLIP 初筛",
        action: "navigate-to",
        hash: routeHash(project.id, "screening"),
      };
    }
    if (!project.screening.selectedCandidates) {
      return {
        title: "复核 DrugCLIP 回传候选，选择进入 HADDOCK 的化合物",
        description: "选择最多 10 个有效候选；只有已选候选可以逐个准备 HADDOCK 材料。",
        label: "复核回传候选",
        action: "navigate-to",
        hash: routeHash(project.id, "screening"),
      };
    }
    if (!Number(workflow.haddockValidated || 0)) {
      return {
        title: "为已选候选准备 HADDOCK 材料并回传结果",
        description: "每个候选独立提交公共 HADDOCK；回传真实结果包后，系统解析最佳 HADDOCK score、模型与簇。",
        label: "进入 HADDOCK 小分子",
        action: "navigate-to",
        hash: routeHash(project.id, "haddock"),
      };
    }
    if (!Number(workflow.hits || 0)) {
      return {
        title: "按最佳 HADDOCK score 排序并确认 1–3 个苗头化合物",
        description: "系统优先显示最佳 HADDOCK score；由研究人员最终确认苗头，不把分数直接当作实验活性。",
        label: "确认苗头化合物",
        action: "navigate-to",
        hash: routeHash(project.id, "hits"),
      };
    }
    if (Number(workflow.gromacsValidated || 0) < Number(workflow.hits || 0)) {
      return {
        title: "为已确认苗头生成 GROMACS 半自动输入包",
        description: "把输入包复制到课题组 Linux 计算器运行，回传真实 .log/.xvg 结果。",
        label: "进入 GROMACS 模拟",
        action: "navigate-to",
        hash: routeHash(project.id, "gromacs"),
      };
    }
    if (Number(workflow.admetValidated || 0) < Number(workflow.hits || 0)) {
      return {
        title: "为苗头化合物准备 ADMETlab 3.0 半自动评价",
        description: "GROMACS 结果已回传。导出苗头 SMILES，在 ADMETlab 官网运行后上传真实结果。",
        label: "进入 ADMET 预测",
        action: "navigate-to",
        hash: routeHash(project.id, "admet"),
      };
    }
    return {
      title: "主流程已完成，可审阅并导出最终研究报告",
      description: "结构、DrugCLIP、HADDOCK、苗头、GROMACS 与 ADMETlab 已形成完整证据链；HDOCK 独立路线可按需使用。",
      label: "查看研究报告",
      action: "navigate-to",
      hash: routeHash(project.id, "report"),
    };
  }

  function renderProjectHome(project, audit) {
    const decision = projectDecision(project);
    const structureDone = Boolean(project.structure.id);
    const screeningDone = Number(project.screening?.validatedJobs || 0) > 0;
    const selectedCandidateCount = Number(project.screening?.selectedCandidates || 0);
    const workflow = project.workflow || {};
    const haddockValidated = Number(workflow.haddockValidated || 0);
    const hitCount = Number(workflow.hits || 0);
    const gromacsDone = hitCount > 0 && Number(workflow.gromacsValidated || 0) >= hitCount;
    const admetDone = hitCount > 0 && Number(workflow.admetValidated || 0) >= hitCount;
    const haddockDone = haddockValidated > 0;
    const hitsDone = hitCount > 0;
    const hdockDone = (state.currentHdockJobs || []).some((job) => job.status === "validated");
    const liveCount = state.integrations.filter((item) => item.status === "connected").length;
    const manualCount = state.integrations.filter((item) => item.status === "manual_bridge").length;
    const nodes = [
      {
        title: "靶点与结构",
        state: structureDone ? "done" : "current",
        status: structureDone ? `${project.structure.id} 已确认` : "待确认真实候选",
        hash: routeHash(project.id, "structure"),
      },
      {
        title: "DrugCLIP 初筛",
        state: screeningDone ? "done" : structureDone ? "current" : "pending",
        status: screeningDone
          ? `${project.screening.validatedJobs} 个回传任务已校验`
          : structureDone
            ? "半自动初筛"
            : "等待结构确认",
        hash: routeHash(project.id, "screening"),
      },
      {
        title: "HADDOCK 对接",
        state: haddockDone ? "done" : selectedCandidateCount > 0 ? "current" : "pending",
        status: selectedCandidateCount > 0
          ? haddockDone
            ? `${haddockValidated} 个结果已校验`
            : `${selectedCandidateCount} 个候选待对接`
          : "等待 DrugCLIP 选候选",
        hash: routeHash(project.id, "haddock"),
      },
      {
        title: "苗头确认",
        state: hitsDone ? "done" : haddockDone ? "current" : "pending",
        status: hitsDone ? `已确认 ${hitCount} 个苗头` : "人工确认 1–3 个",
        hash: routeHash(project.id, "hits"),
      },
      {
        title: "GROMACS",
        state: gromacsDone ? "done" : hitsDone ? "current" : "pending",
        status: gromacsDone ? `${workflow.gromacsValidated} 个结果已校验` : hitsDone ? "待 Linux 结果" : "等待苗头",
        hash: routeHash(project.id, "gromacs"),
      },
      {
        title: "ADMETlab",
        state: admetDone ? "done" : gromacsDone ? "current" : "pending",
        status: admetDone ? `${workflow.admetValidated} 个结果已校验` : gromacsDone ? "待官网结果回传" : "等待 GROMACS",
        hash: routeHash(project.id, "admet"),
      },
      {
        title: "研究报告",
        state: admetDone ? "done" : hitsDone ? "current" : "pending",
        status: admetDone ? "完整主流程报告" : "阶段性报告",
        hash: routeHash(project.id, "report"),
      },
    ];
    return `<div class="view-enter">
      <div class="page-head">
        <div class="page-head-copy"><p class="page-kicker">${escapeHtml(project.code)}</p><h1>${escapeHtml(project.name)}</h1><p>${escapeHtml(project.target.name)} · ${escapeHtml(project.target.organism)} · UniProt ${escapeHtml(project.target.accession)}</p></div>
        <div class="page-actions"><button class="btn btn-secondary" type="button" data-action="navigate-to" data-hash="${routeHash(project.id, "files")}">${icon("folder", 17)} 项目文件</button><button class="btn btn-primary" type="button" data-action="navigate-to" data-hash="${routeHash(project.id, "report")}">${icon("file", 17)} 查看真实报告</button></div>
      </div>
      <section class="project-hero-live">
        <div class="project-hero-live-main">
          <div class="project-status-line"><span class="chip ${stageMeta(project).chip}">${escapeHtml(stageMeta(project).label)}</span><span class="project-code">创建于 ${formatDateTime(project.createdAt)} · ${escapeHtml(project.createdBy.displayName)}</span></div>
          <h2>${escapeHtml(project.target.gene || project.target.accession)} 的真实研究档案</h2>
          <div class="hero-callout"><small>当前下一步</small><strong>${escapeHtml(decision.title)}</strong><p>${escapeHtml(decision.description)}</p></div>
          <div class="hero-actions"><button class="btn btn-primary btn-lg" type="button" data-action="${decision.action}" data-hash="${decision.hash}">${escapeHtml(decision.label)} ${icon("arrowRight", 17)}</button><button class="btn btn-secondary btn-lg" type="button" data-action="navigate-to" data-hash="${routeHash(project.id, "files")}">${icon("upload", 17)} 上传项目文件</button></div>
        </div>
        <aside class="project-hero-live-side">
          <div><h3>主流程状态</h3><p>公开直连 ${liveCount} 个 · 半自动桥接 ${manualCount} 个</p><ul class="real-state-list"><li><span>结构与 DrugCLIP</span><span class="${structureDone && screeningDone ? "state-ok" : "state-blocked"}">${structureDone ? "结构✓ " : "结构待确认 "}${screeningDone ? "DrugCLIP✓" : "DrugCLIP待回传"}</span></li><li><span>HADDOCK</span><span class="${haddockDone ? "state-ok" : "state-blocked"}">${haddockDone ? `${haddockValidated} 个结果已校验` : "待候选对接"}</span></li><li><span>苗头化合物</span><span class="${hitsDone ? "state-ok" : "state-blocked"}">${hitsDone ? `已确认 ${hitCount} 个` : "待人工确认 1–3 个"}</span></li><li><span>GROMACS</span><span class="${gromacsDone ? "state-ok" : "state-blocked"}">${gromacsDone ? "真实结果已解析" : "待苗头/Linux 验证"}</span></li><li><span>ADMETlab</span><span class="${admetDone ? "state-ok" : "state-blocked"}">${admetDone ? "结果已合并" : "待 GROMACS 后回传"}</span></li><li><span>可选 / 独立路线</span><span class="state-ok">${hdockDone ? "HDOCK✓" : "HDOCK 独立可用"}</span></li></ul></div>
          <p>所有确认与上传都会写入审计日志，并带有真实操作人和时间。</p>
        </aside>
      </section>
      <section class="panel pipeline-panel live-pipeline">
        <div class="pipeline-top"><h2>真实流程轨迹</h2><span>已实现步骤可进入；未接入计算模块保留边界页</span></div>
        <div class="pipeline-scroll"><div class="pipeline-track">${nodes
          .map(
            (node, index) => `<button class="pipeline-node is-${node.state}" type="button" data-action="navigate-to" data-hash="${node.hash}"><span class="pipeline-node-number">${node.state === "done" ? icon("check", 14) : String(index + 1).padStart(2, "0")}</span><span class="pipeline-node-copy"><span class="pipeline-node-title">${node.title}</span><span class="pipeline-node-status">${escapeHtml(node.status)}</span></span></button>`,
          )
          .join("")}</div></div>
      </section>
      <div class="project-lower-grid">
        <div class="project-lower-stack">
          <section class="panel" aria-labelledby="targetFactsTitle"><div class="panel-header"><div><h2 id="targetFactsTitle">真实靶点快照</h2><p>创建项目时从 UniProt 获取并保存在数据库中</p></div><span class="pdb-mark">${escapeHtml(project.target.uniprotId || "UniProt")}</span></div><dl class="target-facts-live"><div><dt>靶点名称</dt><dd>${escapeHtml(project.target.name)}</dd></div><div><dt>基因</dt><dd>${escapeHtml(project.target.gene || "未注释")}</dd></div><div><dt>物种</dt><dd>${escapeHtml(project.target.organism)}</dd></div><div><dt>序列长度</dt><dd>${project.target.length ? `${project.target.length} aa` : "未提供"}</dd></div><div><dt>UniProt 编号</dt><dd>${escapeHtml(project.target.accession)}</dd></div><div><dt>条目类型</dt><dd>${project.target.reviewed ? "Reviewed / Swiss-Prot" : "UniProtKB"}</dd></div></dl><div class="panel-body" style="padding-top:14px"><a class="link" href="${escapeHtml(project.target.sourceUrl)}" target="_blank" rel="noreferrer">在 UniProt 查看原始记录 ${icon("external", 15)}</a></div></section>
          <section class="panel" aria-labelledby="boundaryTitle"><div class="panel-header"><div><h2 id="boundaryTitle">模块真实边界</h2><p>公开查询已连接；其余模块等待资源确认</p></div><a class="link" href="#/boundaries" data-nav-link>全部状态 ${icon("chevronRight", 15)}</a></div><div class="boundary-mini-list">${renderBoundaryMiniRows()}</div></section>
        </div>
        <aside class="project-lower-stack">
          <section class="panel"><div class="panel-header"><div><h2>审计记录</h2><p>真实操作人、时间与项目事件</p></div></div><div class="audit-list">${renderAuditItems(audit, 8)}</div></section>
          <section class="panel target-snapshot"><div class="snapshot-head"><div><h2>项目档案</h2><p>数据库持久化位置</p></div><span class="pdb-mark">SQLite</span></div><dl class="snapshot-facts"><div><dt>项目编号</dt><dd>${escapeHtml(project.code)}</dd></div><div><dt>创建人</dt><dd>${escapeHtml(project.createdBy.displayName)}</dd></div><div><dt>文件数量</dt><dd>${state.currentFiles.length} 个真实文件</dd></div><div><dt>最近更新</dt><dd>${formatDateTime(project.updatedAt)}</dd></div></dl></section>
        </aside>
      </div>
    </div>`;
  }

  function renderBoundaryMiniRows() {
    const connected = state.integrations.filter((item) => item.status === "connected");
    const manual = state.integrations.filter((item) => item.status === "manual_bridge");
    const blocked = state.integrations.filter((item) => item.status === "not_configured");
    return [
      ...connected.map(
        (item) => `<div class="boundary-mini-row"><span class="boundary-mini-icon is-connected">${icon("checkCircle", 17)}</span><span><strong>${escapeHtml(item.name)} · 已连接</strong><small>${escapeHtml(item.description)}</small></span></div>`,
      ),
      ...manual.map(
        (item) => `<div class="boundary-mini-row"><span class="boundary-mini-icon is-manual">${icon("globe", 17)}</span><span><strong>${escapeHtml(item.name)} · 半自动可用</strong><small>${escapeHtml(item.description)}</small></span></div>`,
      ),
      ...blocked.slice(0, 4).map(
        (item) => `<div class="boundary-mini-row"><span class="boundary-mini-icon">${icon("lock", 17)}</span><span><strong>${escapeHtml(item.name)} · 未接入</strong><small>${escapeHtml(item.description)}</small></span></div>`,
      ),
    ].join("");
  }

  function renderStructurePage(project) {
    const structures = state.structures;
    const selected =
      structures.find((item) => item.id === state.ui.selectedStructureId) ||
      structures.find((item) => item.confirmed) ||
      structures[0] ||
      null;
    if (selected && state.ui.selectedStructureId !== selected.id) {
      state.ui.selectedStructureId = selected.id;
    }
    const confirmed = Boolean(selected?.confirmed);
    const canConfirm = selected && (selected.grade === "green" || state.user.role === "expert_admin");
    const source = state.structureSource || {};
    const optionsHtml = structures
      .map((item) => {
        const active = item.id === selected?.id;
        return `<button class="structure-option ${active ? "is-selected" : ""}" type="button" data-action="select-structure" data-id="${escapeHtml(item.id)}" aria-pressed="${active}">
          <span class="structure-option-main">
            <span class="structure-option-title"><strong>${escapeHtml(item.id)}</strong><span class="chip ${item.grade === "green" ? "chip-success" : "chip-warning"}">${escapeHtml(item.gradeLabel)}</span>${item.confirmed ? `<span class="chip chip-outline no-dot">当前已确认</span>` : ""}</span>
            <p>${escapeHtml(item.title || item.source)}</p>
            <span class="structure-tags"><span>${escapeHtml(item.source)}</span><span>${escapeHtml(item.method || "方法未提供")}</span><span>分辨率 ${escapeHtml(item.resolution || "未提供")}</span><span>链段 ${escapeHtml(item.chains || "见原始记录")}</span><span>${escapeHtml(item.ligands || "")}</span></span>
          </span>
          <span class="structure-option-side"><span class="selection-radio" aria-hidden="true"></span></span>
        </button>`;
      })
      .join("");
    const meta = selected?.metadata || {};
    const modelInfo =
      selected?.source === "AlphaFold DB"
        ? `模型版本 ${meta.latestVersion ?? "—"} · 创建于 ${formatDate(meta.modelCreatedDate)}${meta.globalMetricValue ? ` · pLDDT 均值 ${Number(meta.globalMetricValue).toFixed(1)}` : ""}`
        : `发布日期 ${formatDate(meta.releaseDate)} · 修订日期 ${formatDate(meta.revisionDate)}${meta.depositedAtomCount ? ` · ${meta.depositedAtomCount} 个沉积原子` : ""}`;
    return `<div class="view-enter">
      <div class="page-head">
        <div class="page-head-copy"><p class="page-kicker">流程 01 · 靶点与结构</p><h1>从官方数据源选择并确认真实结构</h1><p>候选来自 UniProt 的 PDB 交叉引用、RCSB Data API 与 AlphaFold DB。快照保存在项目数据库，不生成虚构结构或指标。</p></div>
        <div class="page-actions"><button class="btn btn-secondary" type="button" data-action="refresh-structures" ${state.ui.structuresLoading ? "disabled" : ""}>${state.ui.structuresLoading ? '<span class="spinner"></span> 正在刷新' : `${icon("refresh", 17)} 刷新公开数据`}</button></div>
      </div>
      <section class="panel target-strip" aria-label="当前靶点摘要">
        <div class="target-strip-main"><span class="target-emblem">${escapeHtml((project.target.gene || project.target.accession).slice(0, 4).toUpperCase())}</span><span><strong>${escapeHtml(project.target.name)}</strong><small>${escapeHtml(project.target.organism)} · ${escapeHtml(project.target.accession)}</small></span></div>
        <div class="target-fact"><small>UniProt</small><strong>${escapeHtml(project.target.accession)}</strong></div>
        <div class="target-fact"><small>序列长度</small><strong>${project.target.length ? `${project.target.length} aa` : "—"}</strong></div>
        <div class="target-fact"><small>PDB 交叉引用</small><strong>${source.pdbReferenceCount ?? project.target.pdbCount ?? "—"} 条</strong></div>
        <div class="target-fact"><small>本次实验候选</small><strong>${source.shownExperimentalCount ?? structures.filter((item) => item.source === "RCSB PDB").length} 个</strong></div>
        <div class="target-strip-status"><span class="chip ${project.structure.id ? "chip-success" : "chip-warning"}">${project.structure.id ? `已确认 ${escapeHtml(project.structure.id)}` : "尚未确认结构"}</span></div>
      </section>
      ${
        state.ui.structuresError
          ? `<div class="in-flight-banner is-error" role="alert">${icon("alert", 18)}<span>${escapeHtml(state.ui.structuresError)}</span></div>`
          : state.ui.structuresLoading
            ? `<div class="in-flight-banner" role="status">${icon("refresh", 18)}<span>正在刷新 UniProt、RCSB PDB 与 AlphaFold DB 的真实数据，请稍候…</span></div>`
            : `<div class="info-banner" style="margin-bottom:16px">${icon("globe", 18)}<span><strong>真实公开数据快照</strong>最近同步：${formatDateTime(state.structureSource?.fetchedAt)}。${source.warnings?.length ? `部分提示：${escapeHtml(source.warnings.join("；"))}` : "细节可在 RCSB 或 AlphaFold 原始页面复核。"}</span></div>`
      }
      ${
        structures.length
          ? `<div class="structure-grid">
              <section class="panel live-structure-list" aria-labelledby="structureOptionsTitle"><div class="panel-header"><div><h2 id="structureOptionsTitle">真实结构候选</h2><p>实验候选按 UniProt 记录中的分辨率升序排列，AlphaFold 位于末尾</p></div><span class="chip chip-outline no-dot">${structures.length} 个候选</span></div>${optionsHtml}</section>
              <aside class="panel structure-detail-panel" aria-labelledby="structureDetailTitle">
                <div class="assessment-top ${selected.grade === "yellow" ? "is-warning" : ""}"><span class="assessment-light">${icon(selected.grade === "yellow" ? "alert" : "check", 21)}</span><span><strong id="structureDetailTitle">${escapeHtml(selected.gradeLabel)}</strong><small>${escapeHtml(selected.id)} · ${escapeHtml(selected.source)}</small></span></div>
                <div class="structure-detail-body">
                  <h3>${escapeHtml(selected.id)}</h3><p>${escapeHtml(selected.title || "未提供标题")}</p>
                  <dl class="structure-meta"><div><dt>实验 / 预测方法</dt><dd>${escapeHtml(selected.method || "—")}</dd></div><div><dt>分辨率</dt><dd>${escapeHtml(selected.resolution || "—")}</dd></div><div><dt>链与范围</dt><dd>${escapeHtml(selected.chains || "—")}</dd></div><div><dt>非聚合物 / 配体信息</dt><dd>${escapeHtml(selected.ligands || "—")}</dd></div><div><dt>覆盖信息</dt><dd>${escapeHtml(selected.coverage || "—")}</dd></div><div><dt>保存的快照时间</dt><dd>${formatDateTime(selected.fetchedAt)}</dd></div></dl>
                  <p class="detail-note">${escapeHtml(selected.note || "")}<br/><span class="text-muted">${escapeHtml(modelInfo)}</span></p>
                  <a class="structure-title-link" href="${escapeHtml(selected.url)}" target="_blank" rel="noreferrer">在原始数据库查看 ${escapeHtml(selected.id)} ${icon("external", 14)}</a>
                  <div class="structure-confirm-actions">
                    ${
                      confirmed
                        ? `<button class="btn btn-primary btn-lg btn-block" type="button" disabled>${icon("checkCircle", 17)} 当前已确认结构</button><button class="btn btn-secondary btn-block" type="button" data-action="navigate-to" data-hash="${routeHash(project.id, "pocket")}">前往口袋记录 ${icon("arrowRight", 17)}</button>`
                        : `<button class="btn btn-primary btn-lg btn-block" type="button" data-action="confirm-structure" data-id="${escapeHtml(selected.id)}" ${canConfirm ? "" : "disabled"}>${icon(canConfirm ? "checkCircle" : "lock", 17)} ${canConfirm ? `确认使用 ${escapeHtml(selected.id)}` : "需要专家/管理员确认"}</button>`
                    }
                    ${!confirmed && selected.grade === "yellow" && state.user.role !== "expert_admin" ? `<p class="modal-help">该候选属于黄灯或预测结构。普通研究人员可以查看，但必须由专家/管理员核对后确认。</p>` : ""}
                  </div>
                  ${project.pocket.confirmedAt && !confirmed ? `<div class="info-banner is-warning" style="margin-top:14px">${icon("alert", 17)}<span>更改已确认结构会清除当前基于旧结构的手工口袋记录，需要重新记录。</span></div>` : ""}
                </div>
              </aside>
            </div>`
          : `<section class="panel locked-state"><span class="locked-symbol is-danger">${icon("alert", 27)}</span><h2>没有可用的结构候选</h2><p>可能是公开数据源暂无记录或网络暂时不可用。请刷新重试，系统不会用假结构补位。</p><button class="btn btn-primary" type="button" data-action="refresh-structures">${icon("refresh", 17)} 重新同步</button></section>`
      }
    </div>`;
  }

  function predictionStatusMeta(status) {
    if (status === "validated") return { label: "结果已校验", chip: "chip-success" };
    if (status === "rejected") return { label: "输出被拒绝", chip: "chip-danger" };
    return { label: "待外部运行", chip: "chip-warning" };
  }

  function renderPocketPredictionPanel(project) {
    const jobs = state.currentPocketJobs || [];
    const data = state.pocketPredictions;
    const jobCards = jobs
      .map((job) => {
        const meta = predictionStatusMeta(job.status);
        const toolLabel = job.tool === "p2rank" ? "P2Rank" : "fpocket";
        return `<article class="prediction-job-card" data-pocket-job-id="${escapeHtml(job.id)}">
          <div class="screening-job-head"><div><span class="screening-job-external">${escapeHtml(toolLabel)} · ${escapeHtml(job.createdBy.displayName)} · ${formatDateTime(job.createdAt)}</span><h3>${escapeHtml(toolLabel)} 半自动口袋预测</h3></div><span class="chip ${meta.chip}">${meta.label}</span></div>
          ${job.notes ? `<p class="job-notes">${escapeHtml(job.notes)}</p>` : ""}
          ${job.status === "validated" ? `<div class="job-validation-summary">${icon("checkCircle", 16)}<span>已解析 ${job.pocketCount} 个预测口袋 · 输出 SHA-256 ${escapeHtml((job.outputSha256 || "").slice(0, 16))}…</span></div>` : ""}
          ${job.status === "rejected" ? `<div class="job-validation-summary is-error">${icon("alert", 16)}<span>${escapeHtml(job.errorMessage || "输出解析失败")}</span></div>` : ""}
          <div class="screening-job-actions">
            ${job.inputFileId ? `<a class="btn btn-secondary btn-sm" href="/api/files/${escapeHtml(job.inputFileId)}/download">${icon("download", 15)} 下载输入 PDB</a>` : ""}
            <button class="btn btn-primary btn-sm" type="button" data-action="open-pocket-output-upload" data-id="${escapeHtml(job.id)}">${icon("upload", 15)} 上传 ${escapeHtml(toolLabel)} 输出</button>
            ${job.predictionCount > 0 ? `<button class="btn btn-secondary btn-sm" type="button" data-action="view-pocket-predictions" data-id="${escapeHtml(job.id)}">${icon("pocket", 15)} 查看 ${job.pocketCount} 个口袋</button>` : ""}
            ${job.outputFileId ? `<a class="btn btn-secondary btn-sm" href="/api/files/${escapeHtml(job.outputFileId)}/download">${icon("download", 15)} 下载原始输出</a>` : ""}
          </div>
        </article>`;
      })
      .join("");
    const predictions = data?.predictions?.length
      ? `<div class="pocket-prediction-results"><div class="pocket-prediction-results-head"><div><strong>${escapeHtml(data.job.tool === "p2rank" ? "P2Rank" : "fpocket")} 预测口袋</strong><small>${data.predictions.length} 个候选 · 原始输出已归档 · 必须由研究人员确认后才写入项目口袋</small></div><button class="btn btn-secondary btn-sm" type="button" data-action="close-pocket-predictions">收起</button></div>
          <div class="screening-table-wrap"><table class="pocket-prediction-table"><thead><tr><th>排名</th><th>口袋</th><th>Score</th><th>概率 / 可成药性</th><th>体积</th><th>中心坐标</th><th>残基</th><th>确认</th></tr></thead><tbody>${data.predictions
            .map(
              (pocket) => `<tr class="${pocket.selected ? "is-selected" : ""}"><td><strong class="num">#${pocket.rank}</strong></td><td><strong>${escapeHtml(pocket.label)}</strong></td><td class="num">${pocket.score !== null ? Number(pocket.score).toFixed(3) : "—"}</td><td class="num">${pocket.probability !== null ? `P ${Number(pocket.probability).toFixed(2)}` : ""}${pocket.druggability !== null ? ` D ${Number(pocket.druggability).toFixed(2)}` : ""}${pocket.probability === null && pocket.druggability === null ? "—" : ""}</td><td class="num">${pocket.volume !== null ? `${Number(pocket.volume).toFixed(1)} Å³` : "—"}</td><td class="num">${pocket.center.x !== null ? `${pocket.center.x}, ${pocket.center.y}, ${pocket.center.z}` : "—"}</td><td class="pocket-residue-cell">${escapeHtml((pocket.residues || []).join(", ") || "工具未提供")}</td><td><button class="btn ${pocket.selected ? "btn-secondary" : "btn-primary"} btn-sm" type="button" data-action="confirm-predicted-pocket" data-id="${escapeHtml(pocket.id)}" ${pocket.selected ? "disabled" : ""}>${pocket.selected ? "当前已确认" : "确认此口袋"}</button></td></tr>`,
            )
            .join("")}</tbody></table></div></div>`
      : "";
    return `<section class="panel semi-pocket-panel" aria-labelledby="semiPocketTitle">
      <div class="panel-header"><div><h2 id="semiPocketTitle">半自动口袋预测 · fpocket / P2Rank</h2><p>系统准备真实结构 PDB；你在外部运行工具并回传输出；后端解析真实口袋并由你确认</p></div>
        <div class="semi-pocket-prepare"><label for="pocketTool" class="sr-only">口袋预测工具</label><select id="pocketTool" class="sort-select" data-ui="pocketTool"><option value="fpocket" ${state.ui.pocketTool === "fpocket" ? "selected" : ""}>fpocket</option><option value="p2rank" ${state.ui.pocketTool === "p2rank" ? "selected" : ""}>P2Rank</option></select><button class="btn btn-primary btn-sm" type="button" data-action="prepare-pocket-prediction">${icon("plus", 15)} 准备预测任务</button></div>
      </div>
      <div class="pocket-prediction-body">
        <div class="bridge-steps compact-steps"><div><span>1</span><strong>下载结构 PDB</strong><small>由网站从原始结构记录生成</small></div><div><span>2</span><strong>外部运行工具</strong><small>fpocket / P2Rank，真实参数由使用者记录</small></div><div><span>3</span><strong>回传输出</strong><small>ZIP / TAR.GZ / CSV / TXT</small></div><div><span>4</span><strong>解析并确认</strong><small>确认后写入项目口袋与审计</small></div></div>
        ${jobCards ? `<div class="pocket-jobs-list">${jobCards}</div>` : `<div class="live-report-empty" style="margin-top:14px">尚未创建半自动口袋预测任务。选择 fpocket 或 P2Rank 后创建任务并下载输入 PDB。</div>`}
        ${predictions}
      </div>
    </section>`;
  }

  function renderPocketPage(project) {
    if (!project.structure.id) {
      return `<div class="view-enter"><div class="page-head"><div class="page-head-copy"><p class="page-kicker">流程 02 · 口袋记录</p><h1>先确认结构，再准备口袋预测</h1><p>半自动口袋预测与人工记录都必须绑定到已确认真实结构。</p></div></div>${renderLockedState("尚未确认蛋白质结构", "口袋记录必须绑定到一个已确认的结构。请先完成结构确认。", "前往结构候选", "go-structure", "structure")}</div>`;
    }
    const structure = state.structures.find((item) => item.id === project.structure.id) || null;
    const p = project.pocket;
    const confirmed = Boolean(p.confirmedAt);
    return `<div class="view-enter">
      <div class="page-head">
        <div class="page-head-copy"><p class="page-kicker">流程 02 · 口袋记录</p><h1>用半自动预测或人工记录确认真实口袋</h1><p>可准备 fpocket / P2Rank 半自动任务并解析真实输出；也可以直接手工记录。无论哪种来源，都必须由研究人员确认后写入项目。</p></div>
        <div class="page-actions"><button class="btn btn-secondary" type="button" data-action="navigate-to" data-hash="${routeHash(project.id, "structure")}">${icon("structure", 17)} 查看已确认结构</button></div>
      </div>
      ${renderPocketPredictionPanel(project)}
      <div class="info-banner" style="margin:16px 0">${icon("info", 18)}<span><strong>人工记录仍可独立使用</strong>如果没有运行外部工具，可在下方直接填写外部核对结果；人工记录与 fpocket/P2Rank 预测的 source 会分别保存，不会互相冒充。</span></div>
      <div class="section-title-row"><div><h2>人工口袋记录</h2><p>直接填写真实人工核对结果；确认后写入项目口袋与审计</p></div></div>
      <div class="manual-pocket-layout">
        <form class="panel manual-pocket-form" id="pocketForm">
          <h2>人工口袋确认记录</h2><p>所有带 * 的字段为必填。保存后可由原确认人更新，所有修改都会写入审计日志。</p>
          <div class="field"><label for="pocketLabel">口袋名称 / 位点 *</label><input id="pocketLabel" type="text" maxlength="120" value="${escapeHtml(p.label)}" placeholder="例如：ATP 结合位点 / 正构口袋" required /><p class="field-hint">使用课题组能够理解并复核的名称，不要求来自自动预测器。</p></div>
          <div class="field"><label for="pocketResidues">关键残基 *</label><input id="pocketResidues" type="text" maxlength="600" value="${escapeHtml(p.residues)}" placeholder="例如：Lys745, Met793, Cys797" required /><p class="field-hint">填写你在外部结构工具中实际核对的残基；可包含链标识。</p></div>
          <div class="field"><label for="pocketNote">确认依据与备注</label><textarea id="pocketNote" maxlength="3000" placeholder="说明使用了哪个工具、参考了哪个配体或文献、还存在哪些不确定性。">${escapeHtml(p.note)}</textarea></div>
          <button class="btn btn-primary btn-lg" type="submit">${icon("checkCircle", 17)} ${confirmed ? "更新人工口袋确认" : "保存人工口袋确认"}</button>
        </form>
        <aside class="manual-pocket-side">
          <section class="panel confirmed-pocket-box"><div class="snapshot-head"><div><h3>当前真实确认状态</h3><p>${confirmed ? `由 ${escapeHtml(p.confirmedBy?.displayName || "")} 于 ${formatDateTime(p.confirmedAt)} 保存` : "尚未保存口袋确认"}</p></div><span class="chip ${confirmed ? "chip-success" : "chip-warning"}">${confirmed ? "已确认" : "待确认"}</span></div>${confirmed ? `<p>来源：${escapeHtml(p.source === "p2rank" ? "P2Rank 半自动预测" : p.source === "fpocket" ? "fpocket 半自动预测" : "人工记录（manual_record）")}</p><div class="residue-box"><strong>${escapeHtml(p.label)}</strong><br/>${escapeHtml(p.residues)}${p.note ? `<br/><span class="text-muted">${escapeHtml(p.note)}</span>` : ""}</div>` : `<p>可确认预测口袋，或填写左侧人工记录。记录会绑定到当前已确认结构 <strong>${escapeHtml(project.structure.id)}</strong>。</p>`}</section>
          <section class="panel confirmed-pocket-box"><h3>已确认结构</h3><p><strong>${escapeHtml(project.structure.id)}</strong>${structure ? ` · ${escapeHtml(structure.title || structure.source)}` : ""}</p><p>确认人 ${escapeHtml(project.structure.confirmedBy?.displayName || "—")} · ${formatDateTime(project.structure.confirmedAt)}</p>${structure?.url ? `<a class="link" href="${escapeHtml(structure.url)}" target="_blank" rel="noreferrer" style="margin-top:10px">在原始数据库核对结构 ${icon("external", 15)}</a>` : ""}</section>
          <section class="panel boundary-lock-card"><h3>${icon("globe", 17)} GenomeScreenDB 已支持半自动初筛</h3><p>口袋确认后，可进入 DrugCLIP 半自动初筛：网站准备材料、研究人员自行登录官网提交并回传真实导出文件。</p><button class="btn btn-secondary btn-sm" type="button" data-action="navigate-to" data-hash="${routeHash(project.id, "screening")}" style="margin-top:11px">前往 DrugCLIP 初筛</button></section>
        </aside>
      </div>
    </div>`;
  }

  function screeningStatusMeta(status) {
    if (status === "validated") return { label: "结果已校验", chip: "chip-success" };
    if (status === "rejected") return { label: "导出被拒绝", chip: "chip-danger" };
    if (status === "submitted") return { label: "已记录 · 待回传", chip: "chip-warning" };
    return { label: "待提交", chip: "chip-neutral" };
  }

  function renderScreeningPage(project) {
    if (!project.structure.id) {
      return `<div class="view-enter"><div class="page-head"><div class="page-head-copy"><p class="page-kicker">流程 02 · GenomeScreenDB 初筛</p><h1>先确认结构，再进行 DrugCLIP 半自动初筛</h1><p>输入材料必须绑定到真实已确认结构。</p></div></div>${renderLockedState("尚未确认蛋白质结构", "请先完成真实结构确认。", "前往结构候选", "go-structure", "structure")}</div>`;
    }
    const form = state.ui.screeningForm;
    const jobs = state.currentJobs || [];
    const materialFiles = state.currentFiles.filter(
      (file) => file.category === "drugclip_input",
    );
    const jobCards = jobs
      .map((job) => {
        const meta = screeningStatusMeta(job.status);
        return `<article class="screening-job-card" data-job-id="${escapeHtml(job.id)}">
          <div class="screening-job-head"><div><span class="screening-job-external">${escapeHtml(job.externalJobId || "未填写外部任务 ID")}</span><h3>${escapeHtml(job.jobName)}</h3></div><span class="chip ${meta.chip}">${meta.label}</span></div>
          <dl class="screening-job-facts"><div><dt>分子库</dt><dd>${escapeHtml(job.moleculeLibrary)}</dd></div><div><dt>筛选模型</dt><dd>${escapeHtml(job.screeningModel)}</dd></div><div><dt>Top-K</dt><dd>${job.topK ?? "—"}</dd></div><div><dt>记录人 / 时间</dt><dd>${escapeHtml(job.createdBy.displayName)} · ${formatDateTime(job.createdAt)}</dd></div></dl>
          ${job.status === "validated" ? `<div class="job-validation-summary">${icon("checkCircle", 16)}<span>已解析 ${job.validRowCount} / ${job.rowCount} 行有效候选并保存原始文件 SHA-256：<span class="num">${escapeHtml((job.exportSha256 || "").slice(0, 16))}…</span></span></div>` : ""}
          ${job.status === "rejected" ? `<div class="job-validation-summary is-error">${icon("alert", 16)}<span>${escapeHtml(job.errorMessage || "导出文件校验失败")}</span></div>` : ""}
          ${job.notes ? `<p class="job-notes">${escapeHtml(job.notes)}</p>` : ""}
          <div class="screening-job-actions">
            ${job.status !== "validated" || job.candidateCount === 0 ? `<button class="btn btn-primary btn-sm" type="button" data-action="open-export-upload" data-id="${escapeHtml(job.id)}">${icon("upload", 15)} ${job.status === "rejected" ? "重新上传导出" : "上传 DrugCLIP 结果"}</button>` : ""}
            ${job.candidateCount > 0 ? `<button class="btn btn-secondary btn-sm" type="button" data-action="view-screening-candidates" data-id="${escapeHtml(job.id)}">${icon("search", 15)} 查看 ${job.candidateCount} 条候选</button>` : ""}
            ${job.exportFileId ? `<a class="btn btn-secondary btn-sm" href="/api/files/${escapeHtml(job.exportFileId)}/download">${icon("download", 15)} 下载原始导出</a>` : ""}
          </div>
        </article>`;
      })
      .join("");
    const candidateData = state.screeningCandidates;
    const candidateRows =
      candidateData?.candidates
        ?.map((candidate) => {
          const checkboxDisabled =
            !candidate.isValid ||
            (!candidate.selected && Number(candidateData.selectedTotal || 0) >= 10);
          return `<tr class="${candidate.selected ? "is-selected" : ""} ${candidate.isValid ? "" : "is-invalid"}">
            <td class="cell-select"><input type="checkbox" data-change="screening-candidate-select" data-id="${escapeHtml(candidate.id)}" aria-label="选择候选 ${escapeHtml(candidate.externalCompoundId)}" ${candidate.selected ? "checked" : ""} ${checkboxDisabled ? "disabled" : ""} /></td>
            <td data-label="排名"><span class="num">${candidate.rank ?? "—"}</span></td>
            <td data-label="化合物"><strong>${escapeHtml(candidate.externalCompoundId)}</strong>${candidate.name && candidate.name !== candidate.externalCompoundId ? `<small>${escapeHtml(candidate.name)}</small>` : ""}</td>
            <td data-label="分子库">${escapeHtml(candidate.libraryName || "—")}</td>
            <td data-label="SMILES"><code class="smiles-cell" title="${escapeHtml(candidate.smiles)}">${escapeHtml(candidate.smiles || "—")}</code></td>
            <td data-label="DrugCLIP score"><strong class="num">${candidate.score !== null && candidate.score !== undefined ? Number(candidate.score).toFixed(4) : "—"}</strong></td>
            <td data-label="Vina"><span class="num">${candidate.vinaDockingScore !== null && candidate.vinaDockingScore !== undefined ? Number(candidate.vinaDockingScore).toFixed(2) : "—"}</span></td>
            <td data-label="质量">${candidate.isValid ? `<span class="chip chip-success">有效</span>` : `<span class="chip chip-danger" title="${escapeHtml(candidate.validationMessage)}">待核查</span>`}</td>
          </tr>`;
        })
        .join("") || "";
    const candidateSection = candidateData
      ? `<section class="panel candidate-results-panel" aria-labelledby="candidateResultsTitle">
          <div class="panel-header"><div><h2 id="candidateResultsTitle">DrugCLIP 回传候选</h2><p>任务 ${escapeHtml(candidateData.job.externalJobId)} · 共 ${candidateData.total} 行，显示前 ${candidateData.candidates.length} 条 · 全项目已选 ${candidateData.selectedTotal} / 10</p></div><span class="chip ${candidateData.job.status === "validated" ? "chip-success" : "chip-danger"}">${escapeHtml(candidateData.job.jobName)}</span></div>
          ${
            candidateData.validation?.warnings?.length
              ? `<div class="info-banner is-warning" style="margin:14px 18px">${icon("alert", 17)}<span><strong>解析提示</strong>${escapeHtml(candidateData.validation.warnings.join("；"))}</span></div>`
              : ""
          }
          <div class="screening-table-wrap"><table class="screening-candidate-table"><thead><tr><th><span class="sr-only">选择</span></th><th>排名</th><th>化合物</th><th>分子库</th><th>SMILES</th><th>DrugCLIP score</th><th>Vina</th><th>质量</th></tr></thead><tbody>${candidateRows}</tbody></table></div>
          <div class="candidate-selection-note">${icon("info", 16)}<span>最多选择 10 个真实回传候选进入后续流程。勾选结果由后端保存并写入审计；未接入的 ADMET、HADDOCK、HDOCK 与 GROMACS 不会自动运行。</span></div>
        </section>`
      : "";
    return `<div class="view-enter">
      <div class="page-head">
        <div class="page-head-copy"><p class="page-kicker">流程 03 · GenomeScreenDB 初筛</p><h1>使用 DrugCLIP 半自动完成真实回传与候选复核</h1><p>系统准备真实结构材料和提交清单；研究人员自行登录 DrugCLIP 官网，使用 Drug The Whole Genome 提交任务并导出结果，再回传本系统完成校验与解析。</p></div>
        <div class="page-actions"><a class="btn btn-secondary" href="https://drugclip.com/index" target="_blank" rel="noreferrer">${icon("external", 17)} 打开 DrugCLIP 官网</a></div>
      </div>
      <div class="info-banner manual-bridge-banner" style="margin-bottom:18px">${icon("shield", 18)}<span><strong>人工桥接边界</strong>本系统不保存 DrugCLIP 用户名或密码，不自动登录，不调用其未公开的私有接口。你只上传自己有权下载并使用的真实导出文件。</span></div>
      <div class="screening-layout">
        <div class="screening-main">
          <section class="panel material-panel" aria-labelledby="materialTitle">
            <div class="panel-header"><div><h2 id="materialTitle">1　准备输入材料与提交清单</h2><p>绑定已确认结构、人工口袋与 SHA-256，供你在官网自行提交时核对</p></div><button class="btn btn-primary btn-sm" type="button" data-action="prepare-drugclip-material">${icon("download", 15)} 准备 / 更新材料</button></div>
            <div class="panel-body">
              <dl class="screening-prep-facts"><div><dt>已确认结构</dt><dd>${escapeHtml(project.structure.id)}</dd></div><div><dt>结构确认人</dt><dd>${escapeHtml(project.structure.confirmedBy?.displayName || "—")}</dd></div><div><dt>可选口袋信息</dt><dd>${escapeHtml(project.pocket.confirmedAt ? project.pocket.label : "未指定（可选）")}</dd></div><div><dt>可选关键残基</dt><dd>${escapeHtml(project.pocket.confirmedAt ? project.pocket.residues : "未指定（可选）")}</dd></div></dl>
              ${
                materialFiles.length
                  ? `<div class="material-download-list">${materialFiles
                      .map(
                        (file) => `<div class="material-download-row"><span><strong>${escapeHtml(file.originalName)}</strong><small>${formatBytes(file.size)} · SHA-256 ${escapeHtml(file.sha256.slice(0, 16))}…</small></span><a class="btn btn-secondary btn-sm" href="${escapeHtml(file.downloadUrl)}">${icon("download", 15)} 下载</a></div>`,
                      )
                      .join("")}</div>`
                  : `<div class="live-report-empty" style="margin-top:14px">尚未生成 DrugCLIP 输入材料。点击右上角按钮，后端会从原始公开数据库下载真实结构文件，并生成提交清单 JSON。</div>`
              }
              <div class="bridge-steps"><div><span>1</span><strong>下载材料</strong><small>蛋白结构文件 + JSON 提交清单</small></div><div><span>2</span><strong>自行登录官网</strong><small>使用 DrugCLIP 账号；密码不进入本系统</small></div><div><span>3</span><strong>提交任务</strong><small>选择 Drug The Whole Genome 与所用模型</small></div><div><span>4</span><strong>下载导出并回传</strong><small>CSV / TSV / JSON / XLSX / ZIP</small></div></div>
            </div>
          </section>
          <form class="panel manual-job-form" id="screeningJobForm">
            <div class="panel-header"><div><h2>2　记录我在 DrugCLIP 提交的任务</h2><p>请按官网任务记录填写，用于后续结果文件归属与复现</p></div></div>
            <div class="panel-body">
              <div class="screening-form-grid">
                <div class="field"><label for="screeningJobName">任务名称 *</label><input id="screeningJobName" type="text" maxlength="160" value="${escapeHtml(form.jobName)}" placeholder="与 DrugCLIP 页面一致的任务名称" data-ui="screeningForm.jobName" /></div>
                <div class="field"><label for="screeningExternalJobId">DrugCLIP 任务 ID *</label><input id="screeningExternalJobId" type="text" maxlength="160" value="${escapeHtml(form.externalJobId)}" placeholder="官网任务列表显示的 Job ID" data-ui="screeningForm.externalJobId" /></div>
                <div class="field"><label for="screeningModel">筛选模型 *</label><input id="screeningModel" type="text" maxlength="120" value="${escapeHtml(form.screeningModel)}" placeholder="填写官网实际选择的模型名称" data-ui="screeningForm.screeningModel" /></div>
                <div class="field"><label for="screeningTopK">Top-K</label><input id="screeningTopK" type="number" min="1" max="10000" step="1" value="${escapeHtml(form.topK)}" data-ui="screeningForm.topK" /></div>
                <div class="field"><label for="screeningLibrary">分子库</label><input id="screeningLibrary" type="text" value="Drug The Whole Genome" readonly /><p class="field-hint">当前半自动流程面向 GenomeScreenDB / Drug The Whole Genome。</p></div>
                <div class="field"><label for="screeningNotes">备注</label><input id="screeningNotes" type="text" maxlength="3000" value="${escapeHtml(form.notes)}" placeholder="可记录官网任务时间、页面提示或其他信息" data-ui="screeningForm.notes" /></div>
              </div>
              <button class="btn btn-primary" type="submit">${icon("plus", 17)} 保存人工任务记录</button>
            </div>
          </form>
        </div>
        <aside class="screening-side">
          <section class="panel screening-jobs-panel" aria-labelledby="screeningJobsTitle">
            <div class="panel-header"><div><h2 id="screeningJobsTitle">手动任务与回传校验</h2><p>${jobs.length} 个人工任务 · 原始文件、SHA-256、解析结果与审计全部留痕</p></div></div>
            <div class="screening-jobs-list">${jobCards || `<div class="table-empty"><span class="table-empty-icon">${icon("globe", 23)}</span><h3>尚未记录 DrugCLIP 任务</h3><p>准备好材料并自行在官网提交后，在左侧填写任务 ID 与模型，再回传导出文件。</p></div>`}</div>
          </section>
          <section class="panel screening-rules"><h3>${icon("info", 17)} 回传文件会经过哪些校验</h3><ol><li>文件扩展名、大小与非空检查</li><li>原始文件 SHA-256 与重复导出检查</li><li>SMILES 与 DrugCLIP score 必需列检查</li><li>分数、Vina score 与排名数值解析</li><li>缺失字段、非法 SMILES 与重复编号标记</li><li>原始导出归档；有效候选进入复核，最多选 10 个</li></ol></section>
        </aside>
      </div>
      ${candidateSection}
    </div>`;
  }

  function gromacsStatusMeta(status) {
    if (status === "validated") return { label: "结果已校验", chip: "chip-success" };
    if (status === "rejected") return { label: "归档被拒绝", chip: "chip-danger" };
    return { label: "待 Linux 运行", chip: "chip-warning" };
  }

  function seriesSvg(series, color = "#176b63") {
    if (!Array.isArray(series) || !series.length) return "";
    const xs = series.map((point) => Number(point[0]));
    const ys = series.map((point) => Number(point[1]));
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const width = 420;
    const height = 156;
    const pad = { left: 44, right: 14, top: 14, bottom: 26 };
    const xScale = (value) =>
      pad.left +
      ((value - minX) / Math.max(maxX - minX, 1e-9)) *
        (width - pad.left - pad.right);
    const yScale = (value) =>
      height -
      pad.bottom -
      ((value - minY) / Math.max(maxY - minY, 1e-9)) *
        (height - pad.top - pad.bottom);
    const points = series
      .map((point) => `${xScale(Number(point[0])).toFixed(1)},${yScale(Number(point[1])).toFixed(1)}`)
      .join(" ");
    return `<svg class="gmx-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="由真实 XVG 数据绘制的曲线">
      <g stroke="#d6e1dc" stroke-width="1">
        <path d="M${pad.left} ${pad.top}h${width - pad.left - pad.right}M${pad.left} ${height - pad.bottom}h${width - pad.left - pad.right}"/>
        <path d="M${pad.left} ${pad.top}v${height - pad.top - pad.bottom}"/>
      </g>
      <polyline points="${points}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <g fill="#687c76" font-size="9" font-family="Bahnschrift, sans-serif">
        <text x="${pad.left}" y="${height - 8}">${minX.toFixed(2)}</text>
        <text x="${width - pad.right}" y="${height - 8}" text-anchor="end">${maxX.toFixed(2)}</text>
        <text x="4" y="${pad.top + 8}">${maxY.toFixed(2)}</text>
        <text x="4" y="${height - pad.bottom}">${minY.toFixed(2)}</text>
      </g>
    </svg>`;
  }

  function renderGromacsPage(project) {
    if (!project.structure.id) {
      return `<div class="view-enter"><div class="page-head"><div class="page-head-copy"><p class="page-kicker">流程 04 · GROMACS 模拟</p><h1>先确认蛋白质结构</h1></div></div>${renderLockedState("尚未确认结构", "请先完成真实结构确认。", "前往结构候选", "go-structure", "server")}</div>`;
    }
    const selectedCandidates = (state.currentHits || []).map((hit) => hit.candidate);
    if (!selectedCandidates.length) {
      return `<div class="view-enter"><div class="page-head"><div class="page-head-copy"><p class="page-kicker">流程 04 · GROMACS 模拟</p><h1>先确认 1–3 个苗头化合物</h1><p>GROMACS 输入包只针对 HADDOCK 结果回传后已人工确认的苗头化合物。</p></div></div>${renderLockedState("尚未确认苗头化合物", "请先完成 HADDOCK 回传并人工确认苗头。", "前往苗头化合物", "go-hits", "pocket")}</div>`;
    }
    const form = state.ui.gromacsForm;
    if (!form.candidateId || !selectedCandidates.some((item) => item.id === form.candidateId)) {
      form.candidateId = selectedCandidates[0].id;
    }
    const jobs = state.currentGromacsJobs || [];
    if (!state.activeGromacsJobId && jobs.length) {
      state.activeGromacsJobId =
        jobs.find((job) => job.status === "validated")?.id || jobs[0].id;
    }
    const activeJob =
      jobs.find((job) => job.id === state.activeGromacsJobId) ||
      jobs.find((job) => job.status === "validated") ||
      jobs[0] ||
      null;
    const jobCards = jobs
      .map((job) => {
        const meta = gromacsStatusMeta(job.status);
        return `<article class="gromacs-job-card ${job.id === activeJob?.id ? "is-active" : ""}">
          <div class="screening-job-head"><div><span class="screening-job-external">${escapeHtml(job.candidate?.externalCompoundId || "候选")} · ${escapeHtml(job.templateVersion)}</span><h3>${escapeHtml(job.jobName)}</h3></div><span class="chip ${meta.chip}">${meta.label}</span></div>
          <dl class="screening-job-facts"><div><dt>候选 SMILES</dt><dd>${escapeHtml(job.candidate?.smiles || "—")}</dd></div><div><dt>记录人 / 时间</dt><dd>${escapeHtml(job.createdBy.displayName)} · ${formatDateTime(job.createdAt)}</dd></div></dl>
          ${job.status === "validated" ? `<div class="job-validation-summary">${icon("checkCircle", 16)}<span>已识别 ${job.summary.recognizedFiles.length} 个结果文件 · GROMACS ${escapeHtml(job.toolVersion || "版本未识别")}</span></div>` : ""}
          ${job.status === "rejected" ? `<div class="job-validation-summary is-error">${icon("alert", 16)}<span>${escapeHtml(job.errorMessage || "结果归档解析失败")}</span></div>` : ""}
          <div class="screening-job-actions">
            ${job.packageFileId ? `<a class="btn btn-secondary btn-sm" href="/api/files/${escapeHtml(job.packageFileId)}/download">${icon("download", 15)} 下载输入包</a>` : ""}
            <button class="btn btn-primary btn-sm" type="button" data-action="open-gromacs-result-upload" data-id="${escapeHtml(job.id)}">${icon("upload", 15)} ${job.status === "validated" ? "重新上传结果" : "上传 Linux 结果"}</button>
            ${job.status === "validated" ? `<button class="btn btn-secondary btn-sm" type="button" data-action="view-gromacs-result" data-id="${escapeHtml(job.id)}">查看结果</button>` : ""}
            ${job.resultFileId ? `<a class="btn btn-secondary btn-sm" href="/api/files/${escapeHtml(job.resultFileId)}/download">${icon("download", 15)} 原始结果</a>` : ""}
          </div>
        </article>`;
      })
      .join("");
    const summary = activeJob?.status === "validated" ? activeJob.summary : null;
    const metrics = summary?.metrics || {};
    const stages = summary?.stages || {};
    const resultPanel = summary
      ? `<section class="panel gromacs-result-panel" aria-labelledby="gromacsResultTitle">
          <div class="panel-header"><div><h2 id="gromacsResultTitle">GROMACS 解析结果 · ${escapeHtml(activeJob.jobName)}</h2><p>GROMACS ${escapeHtml(activeJob.toolVersion)} · 归档 SHA-256 ${escapeHtml(activeJob.resultSha256.slice(0, 16))}…</p></div><span class="chip ${summary.completed ? "chip-success" : "chip-warning"}">${summary.completed ? "识别为已完成" : "部分结果"}</span></div>
          <div class="gromacs-result-body">
            <div class="gmx-stage-row">${[
              ["能量最小化", stages.minimization],
              ["NVT 平衡", stages.nvt],
              ["NPT 平衡", stages.npt],
              ["生产模拟 / 分析", stages.production],
            ].map(([label, done]) => `<span class="chip ${done ? "chip-success" : "chip-neutral"}">${escapeHtml(label)}</span>`).join("")}</div>
            <div class="gmx-metric-grid">
              <div><small>RMSD 后段均值</small><strong class="num">${metrics.rmsdMeanTail !== null && metrics.rmsdMeanTail !== undefined ? `${Number(metrics.rmsdMeanTail).toFixed(2)} ${escapeHtml(metrics.rmsdUnit || "")}` : "—"}</strong></div>
              <div><small>RMSF 均值 / 最大</small><strong class="num">${metrics.rmsfMean !== null && metrics.rmsfMean !== undefined ? `${Number(metrics.rmsfMean).toFixed(2)} / ${Number(metrics.rmsfMax).toFixed(2)} ${escapeHtml(metrics.rmsfUnit || "")}` : "—"}</strong></div>
              <div><small>回旋半径均值</small><strong class="num">${metrics.gyrationMean !== null && metrics.gyrationMean !== undefined ? `${Number(metrics.gyrationMean).toFixed(2)} ${escapeHtml(metrics.gyrationUnit || "")}` : "—"}</strong></div>
              <div><small>氢键均值</small><strong class="num">${metrics.hbondMean !== null && metrics.hbondMean !== undefined ? Number(metrics.hbondMean).toFixed(2) : "—"}</strong></div>
            </div>
            ${summary.warnings?.length ? `<div class="info-banner is-warning" style="margin-bottom:14px">${icon("alert", 17)}<span><strong>解析提示</strong>${escapeHtml(summary.warnings.join("；"))}</span></div>` : ""}
            <div class="gmx-chart-grid">
              ${summary.series?.rmsd ? `<article class="gmx-chart-card"><h3>RMSD · ${escapeHtml(summary.series.rmsd.name)}</h3>${seriesSvg(summary.series.rmsd.series, "#176b63")}<small>单位：${escapeHtml(summary.series.rmsd.unit)}；由上传的真实 XVG 绘制</small></article>` : ""}
              ${summary.series?.rmsf ? `<article class="gmx-chart-card"><h3>RMSF · ${escapeHtml(summary.series.rmsf.name)}</h3>${seriesSvg(summary.series.rmsf.series, "#b77b24")}<small>单位：${escapeHtml(summary.series.rmsf.unit)}；由上传的真实 XVG 绘制</small></article>` : ""}
              ${summary.series?.gyration ? `<article class="gmx-chart-card"><h3>回旋半径 · ${escapeHtml(summary.series.gyration.name)}</h3>${seriesSvg(summary.series.gyration.series, "#3e7187")}<small>单位：${escapeHtml(summary.series.gyration.unit)}；由上传的真实 XVG 绘制</small></article>` : ""}
            </div>
            <div class="gmx-file-list"><strong>已识别结果文件</strong><span>${summary.recognizedFiles.map((name) => `<code>${escapeHtml(name)}</code>`).join("")}</span></div>
            <div class="info-banner is-warning">${icon("alert", 17)}<span><strong>科研使用前需专家确认</strong>当前结果为半自动上传与解析结果，不是在本机运行所得。开发草案参数不能直接作为最终科研协议；正式使用前请在课题组 Linux 计算器验证力场、拓扑、时长、重复次数与分析方案。</span></div>
          </div>
        </section>`
      : "";
    return `<div class="view-enter">
      <div class="page-head"><div class="page-head-copy"><p class="page-kicker">流程 04 · GROMACS 半自动验证</p><h1>在课题组 Linux 计算器运行真实 GROMACS，再回传解析</h1><p>当前电脑只负责网站。系统生成标准半自动输入包、运行与分析脚本；Linux 上产生的真实 .log/.xvg 上传后由后端解析并绘图。</p></div></div>
      <div class="info-banner is-warning" style="margin-bottom:18px">${icon("alert", 18)}<span><strong>development-validation-draft-v1 · 仅供 Linux 流程验证</strong>力场、配体拓扑、溶剂、离子、限制、模拟时长和重复次数必须由课题组专家确认后才能用于正式研究。网站不会在本机虚构 GROMACS 结果。</span></div>
      <div class="gromacs-layout">
        <div class="gromacs-main">
          <form class="panel gromacs-package-form" id="gromacsJobForm">
            <div class="panel-header"><div><h2>为已确认苗头准备 GROMACS 半自动包</h2><p>输入包包含真实结构、苗头 SMILES、草案 MDP、环境检查、运行与分析脚本</p></div></div>
            <div class="panel-body">
              <div class="screening-form-grid">
                <div class="field"><label for="gromacsCandidate">已确认苗头化合物 *</label><select id="gromacsCandidate" data-ui="gromacsForm.candidateId">${selectedCandidates.map((candidate) => `<option value="${escapeHtml(candidate.id)}" ${candidate.id === form.candidateId ? "selected" : ""}>${escapeHtml(candidate.externalCompoundId)} · ${escapeHtml(candidate.name || "")} · DrugCLIP ${candidate.score !== null ? Number(candidate.score).toFixed(4) : "—"}</option>`).join("")}</select></div>
                <div class="field"><label for="gromacsJobName">任务名称 *</label><input id="gromacsJobName" type="text" maxlength="160" value="${escapeHtml(form.jobName)}" placeholder="例如：EGFR-候选1 Linux 验证" data-ui="gromacsForm.jobName" /></div>
                <div class="field"><label for="gromacsNotes">备注</label><input id="gromacsNotes" type="text" maxlength="3000" value="${escapeHtml(form.notes)}" placeholder="记录课题组 Linux 计算器、验证批次或专家意见" data-ui="gromacsForm.notes" /></div>
                <div class="field"><label>当前结构</label><input type="text" value="${escapeHtml(project.structure.id)} · ${escapeHtml(project.pocket.confirmedAt ? project.pocket.label : "口袋信息可选未指定")}" readonly /></div>
              </div>
              <button class="btn btn-primary" type="submit">${icon("plus", 17)} 生成 GROMACS 输入包</button>
            </div>
          </form>
          ${resultPanel}
        </div>
        <aside class="gromacs-side">
          <section class="panel screening-jobs-panel" aria-labelledby="gromacsJobsTitle"><div class="panel-header"><div><h2 id="gromacsJobsTitle">GROMACS 半自动任务</h2><p>${jobs.length} 个任务 · 输入包与真实回传归档全部留痕</p></div></div><div class="screening-jobs-list">${jobCards || `<div class="table-empty"><span class="table-empty-icon">${icon("server", 23)}</span><h3>尚未生成 GROMACS 输入包</h3><p>选择已选候选后生成输入包，在 Linux 上验证并回传结果。</p></div>`}</div></section>
          <section class="panel screening-rules"><h3>${icon("info", 17)} Linux 半自动流程</h3><ol><li>下载输入包并解压；阅读 README_LINUX.md</li><li>运行 check_gromacs.sh 检查 gmx 与 GPU</li><li>用课题组验证流程准备 system.gro / topol.top</li><li>运行 run_gromacs.sh 与 analyze_gromacs.sh</li><li>打包 .log/.xvg 回传；无需首次上传大轨迹 .xtc</li><li>网站解析真实结果并绘图；正式研究前由专家确认参数</li></ol></section>
        </aside>
      </div>
    </div>`;
  }

  function bridgeStatusMeta(status) {
    if (status === "validated") return { label: "结果已校验", chip: "chip-success" };
    if (status === "rejected") return { label: "结果被拒绝", chip: "chip-danger" };
    if (status === "submitted") return { label: "已记录 · 待回传", chip: "chip-warning" };
    return { label: "待外部运行", chip: "chip-warning" };
  }

  function renderAdmetPage(project) {
    const selectedCandidates = (state.currentHits || []).map((hit) => hit.candidate);
    if (!selectedCandidates.length) {
      return `<div class="view-enter"><div class="page-head"><div class="page-head-copy"><p class="page-kicker">流程 05 · ADMET 预测</p><h1>先完成 GROMACS 并确认苗头化合物</h1><p>ADMETlab 半自动评价只针对苗头化合物，并按确认的流程顺序在 GROMACS 后开放。</p></div></div>${renderLockedState("尚无苗头化合物", "请先完成 HADDOCK、苗头确认和 GROMACS 结果回传。", "前往苗头化合物", "go-hits", "database")}</div>`;
    }
    const form = state.ui.admetForm;
    const jobs = state.currentAdmetJobs || [];
    const activeJob =
      jobs.find((job) => job.id === state.activeAdmetJobId) ||
      jobs.find((job) => job.status === "validated") ||
      jobs[0] ||
      null;
    const jobCards = jobs
      .map((job) => {
        const meta = bridgeStatusMeta(job.status);
        return `<article class="gromacs-job-card ${job.id === activeJob?.id ? "is-active" : ""}">
          <div class="screening-job-head"><div><span class="screening-job-external">${escapeHtml(job.inputFileName || "ADMETlab input")}</span><h3>${escapeHtml(job.jobName)}</h3></div><span class="chip ${meta.chip}">${meta.label}</span></div>
          ${job.status === "validated" ? `<div class="job-validation-summary">${icon("checkCircle", 16)}<span>已读取 ${job.rowCount} 行，其中 ${job.matchedCount} 行匹配已选候选 · SHA-256 ${escapeHtml(job.resultSha256.slice(0, 16))}…</span></div>` : ""}
          ${job.status === "rejected" ? `<div class="job-validation-summary is-error">${icon("alert", 16)}<span>${escapeHtml(job.errorMessage)}</span></div>` : ""}
          <div class="screening-job-actions">
            ${job.inputFileId ? `<a class="btn btn-secondary btn-sm" href="/api/files/${escapeHtml(job.inputFileId)}/download">${icon("download", 15)} 下载候选 SMILES CSV</a>` : ""}
            <button class="btn btn-primary btn-sm" type="button" data-action="open-admet-result-upload" data-id="${escapeHtml(job.id)}">${icon("upload", 15)} 上传 ADMETlab 结果</button>
            ${job.status === "validated" ? `<button class="btn btn-secondary btn-sm" type="button" data-action="view-admet-results" data-id="${escapeHtml(job.id)}">查看结果</button>` : ""}
            ${job.resultFileId ? `<a class="btn btn-secondary btn-sm" href="/api/files/${escapeHtml(job.resultFileId)}/download">${icon("download", 15)} 原始结果</a>` : ""}
          </div>
        </article>`;
      })
      .join("");
    const resultData = state.admetResults;
    const metricHeaders = (resultData?.metricHeaders || []).slice(0, 10);
    const resultsPanel = resultData
      ? `<section class="panel gromacs-result-panel"><div class="panel-header"><div><h2>ADMETlab 解析结果 · ${escapeHtml(resultData.job.jobName)}</h2><p>${resultData.results.length} 行 · 匹配 ${resultData.results.filter((item) => item.matched).length} 行 · 原始文件 SHA-256 ${escapeHtml((resultData.job.resultSha256 || "").slice(0, 16))}…</p></div><span class="chip chip-success">已校验</span></div><div class="screening-table-wrap"><table class="admet-result-table"><thead><tr><th>化合物编号</th><th>匹配候选</th><th>SMILES</th>${metricHeaders.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead><tbody>${resultData.results
          .map(
            (row) => `<tr class="${row.matched ? "" : "is-invalid"}"><td><strong>${escapeHtml(row.compoundKey)}</strong></td><td>${row.matched ? `<span class="chip chip-success">${escapeHtml(row.candidateExternalId || row.candidateId || "已匹配")}</span>` : `<span class="chip chip-warning">未匹配</span>`}</td><td><code class="smiles-cell">${escapeHtml(row.smiles || "—")}</code></td>${metricHeaders.map((header) => `<td class="num">${escapeHtml(row.endpoints[header] ?? "—")}</td>`).join("")}</tr>`,
          )
          .join("")}</tbody></table></div>${resultData.metricHeaders.length > 10 ? `<div class="candidate-selection-note">${icon("info", 16)}<span>结果文件共识别 ${resultData.metricHeaders.length} 个端点列，页面展示前 10 个；全部端点已保存在原始结果与数据库 JSON 中。</span></div>` : ""}<div class="gromacs-result-body"><div class="info-banner is-warning">${icon("alert", 17)}<span><strong>预测不是实验结论</strong>ADMETlab 结果是计算预测；未匹配行已保留标记但不自动并入候选结论，正式使用前请核对模型版本与适用范围。</span></div></div></section>`
      : "";
    return `<div class="view-enter">
      <div class="page-head"><div class="page-head-copy"><p class="page-kicker">流程 05 · ADMETlab 3.0 半自动</p><h1>导出苗头 SMILES，官网预测后回传并合并</h1><p>网站导出已确认苗头化合物的 CSV；研究人员自行在 ADMETlab 3.0 官网运行并下载结果，再上传回系统按编号或 SMILES 合并。</p></div><div class="page-actions"><a class="btn btn-secondary" href="https://admetlab3.scbdd.com/" target="_blank" rel="noreferrer">${icon("external", 17)} 打开 ADMETlab 3.0</a></div></div>
      <div class="info-banner" style="margin-bottom:18px">${icon("shield", 18)}<span><strong>半自动边界</strong>系统不保存 ADMETlab 账号，不自动提交或抓取官网结果；仅处理研究人员主动上传的真实预测表。</span></div>
      <div class="gromacs-layout"><div class="gromacs-main">
        <form class="panel gromacs-package-form" id="admetJobForm"><div class="panel-header"><div><h2>准备 ADMETlab 任务</h2><p>将 ${selectedCandidates.length} 个已确认苗头导出为 CSV</p></div></div><div class="panel-body"><div class="screening-form-grid"><div class="field"><label for="admetJobName">任务名称 *</label><input id="admetJobName" type="text" maxlength="160" value="${escapeHtml(form.jobName)}" placeholder="例如：EGFR 苗头 ADMETlab 预测" data-ui="admetForm.jobName" /></div><div class="field"><label for="admetNotes">备注</label><input id="admetNotes" type="text" maxlength="3000" value="${escapeHtml(form.notes)}" placeholder="记录模型、设置或日期" data-ui="admetForm.notes" /></div></div><button class="btn btn-primary" type="submit">${icon("download", 17)} 生成苗头 SMILES CSV</button></div></form>
        ${resultsPanel}
      </div><aside class="gromacs-side"><section class="panel screening-jobs-panel"><div class="panel-header"><div><h2>ADMETlab 半自动任务</h2><p>${jobs.length} 个任务 · 原始输入与输出全部归档</p></div></div><div class="screening-jobs-list">${jobCards || `<div class="table-empty"><span class="table-empty-icon">${icon("database", 23)}</span><h3>尚未准备 ADMETlab 任务</h3><p>生成候选 SMILES CSV 后，在 ADMETlab 官网运行并回传结果。</p></div>`}</div></section><section class="panel screening-rules"><h3>${icon("info", 17)} ADMETlab 回传步骤</h3><ol><li>下载候选 SMILES CSV</li><li>自行打开 ADMETlab 3.0 官网，上传或粘贴分子</li><li>按课题组方案运行并下载结果</li><li>上传 CSV/TSV/XLSX/JSON/ZIP</li><li>后端按编号或 SMILES 匹配并保留全部端点</li><li>未匹配行保留标记，不冒充已匹配候选</li></ol></section></aside></div>
    </div>`;
  }

  function renderHdockPage(project) {
    const form = state.ui.hdockForm;
    const jobs = state.currentHdockJobs || [];
    const activeJob =
      jobs.find((job) => job.id === state.activeHdockJobId) ||
      jobs.find((job) => job.status === "validated") ||
      jobs[0] ||
      null;
    const jobCards = jobs
      .map((job) => {
        const meta = bridgeStatusMeta(job.status);
        return `<article class="gromacs-job-card ${job.id === activeJob?.id ? "is-active" : ""}"><div class="screening-job-head"><div><span class="screening-job-external">${escapeHtml(job.dockingMode)} · ${escapeHtml(job.externalJobId || "未填写 HDOCK ID")}</span><h3>${escapeHtml(job.jobName)}</h3></div><span class="chip ${meta.chip}">${meta.label}</span></div><dl class="screening-job-facts"><div><dt>组分 A</dt><dd>${escapeHtml(job.componentAName)}</dd></div><div><dt>组分 B</dt><dd>${escapeHtml(job.componentBName)}</dd></div></dl>${job.status === "validated" ? `<div class="job-validation-summary">${icon("checkCircle", 16)}<span>${job.modelCount} 个模型 · 最佳评分 ${job.parsed?.topScore} · ${escapeHtml(job.parsed?.topModel || "")}</span></div>` : ""}${job.status === "rejected" ? `<div class="job-validation-summary is-error">${icon("alert", 16)}<span>${escapeHtml(job.errorMessage)}</span></div>` : ""}<div class="screening-job-actions">${job.inputAFileId ? `<a class="btn btn-secondary btn-sm" href="/api/files/${escapeHtml(job.inputAFileId)}/download">下载组分 A</a>` : `<button class="btn btn-secondary btn-sm" type="button" data-action="open-hdock-upload" data-id="${escapeHtml(job.id)}" data-kind="input" data-slot="a">上传组分 A</button>`}${job.inputBFileId ? `<a class="btn btn-secondary btn-sm" href="/api/files/${escapeHtml(job.inputBFileId)}/download">下载组分 B</a>` : `<button class="btn btn-secondary btn-sm" type="button" data-action="open-hdock-upload" data-id="${escapeHtml(job.id)}" data-kind="input" data-slot="b">上传组分 B</button>`}<button class="btn btn-primary btn-sm" type="button" data-action="open-hdock-upload" data-id="${escapeHtml(job.id)}" data-kind="result">上传 HDOCK 结果</button>${job.status === "validated" ? `<button class="btn btn-secondary btn-sm" type="button" data-action="view-hdock-result" data-id="${escapeHtml(job.id)}">查看结果</button>` : ""}${job.resultFileId ? `<a class="btn btn-secondary btn-sm" href="/api/files/${escapeHtml(job.resultFileId)}/download">原始结果</a>` : ""}</div></article>`;
      })
      .join("");
    const summary = activeJob?.status === "validated" ? activeJob.parsed : null;
    const resultPanel = summary
      ? `<section class="panel gromacs-result-panel"><div class="panel-header"><div><h2>HDOCK 大分子结果 · ${escapeHtml(activeJob.jobName)}</h2><p>${escapeHtml(activeJob.dockingMode)} · 最佳评分 ${summary.topScore} · ${summary.modelCount} 个模型</p></div><span class="chip chip-success">已校验</span></div><div class="screening-table-wrap"><table class="admet-result-table"><thead><tr><th>排名</th><th>模型</th><th>HDOCK Score</th><th>Confidence</th><th>RMSD</th></tr></thead><tbody>${summary.scores.map((item) => `<tr><td>${item.rank}</td><td><strong>${escapeHtml(item.model)}</strong></td><td class="num">${Number(item.score).toFixed(2)}</td><td class="num">${item.confidence !== null ? Number(item.confidence).toFixed(2) : "—"}</td><td class="num">${item.rmsd !== null ? Number(item.rmsd).toFixed(2) : "—"}</td></tr>`).join("")}</tbody></table></div><div class="gromacs-result-body"><div class="info-banner is-warning">${icon("alert", 17)}<span><strong>独立大分子路线</strong>HDOCK 分数只在本路线展示，不与 DrugCLIP、ADMET 或 HADDOCK 小分子分数比较。评分来自用户回传的真实 HDOCK 结果文件。</span></div></div></section>`
      : "";
    return `<div class="view-enter"><div class="page-head"><div class="page-head-copy"><p class="page-kicker">独立路线 · HDOCK 大分子半自动</p><h1>蛋白质–蛋白质或蛋白质–核酸：人工提交后回传</h1><p>HDOCK 与 DrugCLIP、ADMET、HADDOCK 小分子流程完全分开。系统记录任务、管理组分文件、校验并解析回传评分表。</p></div><div class="page-actions"><a class="btn btn-secondary" href="https://hdock.phys.hust.edu.cn/" target="_blank" rel="noreferrer">${icon("external", 17)} 打开公共 HDOCK</a></div></div><div class="gromacs-layout"><div class="gromacs-main"><form class="panel gromacs-package-form" id="hdockJobForm"><div class="panel-header"><div><h2>新建 HDOCK 大分子记录</h2><p>记录两个组分；上传各自结构文件后自行到公共 HDOCK 提交</p></div></div><div class="panel-body"><div class="screening-form-grid"><div class="field"><label for="hdockJobName">任务名称 *</label><input id="hdockJobName" type="text" maxlength="160" value="${escapeHtml(form.jobName)}" placeholder="例如：EGFR 胞外域–配体蛋白" data-ui="hdockForm.jobName" /></div><div class="field"><label for="hdockMode">对接类型 *</label><select id="hdockMode" data-ui="hdockForm.dockingMode">${[["protein-protein","蛋白质–蛋白质"],["protein-dna","蛋白质–DNA"],["protein-rna","蛋白质–RNA"]].map(([value,label])=>`<option value="${value}" ${form.dockingMode===value?"selected":""}>${label}</option>`).join("")}</select></div><div class="field"><label for="hdockA">组分 A 名称 *</label><input id="hdockA" type="text" maxlength="120" value="${escapeHtml(form.componentAName)}" placeholder="例如：EGFR 胞外域" data-ui="hdockForm.componentAName" /></div><div class="field"><label for="hdockB">组分 B 名称 *</label><input id="hdockB" type="text" maxlength="120" value="${escapeHtml(form.componentBName)}" placeholder="例如：配体蛋白 / DNA / RNA" data-ui="hdockForm.componentBName" /></div><div class="field"><label for="hdockExternal">HDOCK 任务 ID</label><input id="hdockExternal" type="text" maxlength="160" value="${escapeHtml(form.externalJobId)}" placeholder="官网返回的 Job ID，可稍后补充" data-ui="hdockForm.externalJobId" /></div><div class="field"><label for="hdockNotes">备注</label><input id="hdockNotes" type="text" maxlength="3000" value="${escapeHtml(form.notes)}" placeholder="记录提交时间或参数" data-ui="hdockForm.notes" /></div></div><button class="btn btn-primary" type="submit">${icon("plus", 17)} 创建 HDOCK 记录</button></div></form>${resultPanel}</div><aside class="gromacs-side"><section class="panel screening-jobs-panel"><div class="panel-header"><div><h2>HDOCK 大分子任务</h2><p>${jobs.length} 个任务 · 不与小分子路线混排</p></div></div><div class="screening-jobs-list">${jobCards || `<div class="table-empty"><span class="table-empty-icon">${icon("link", 23)}</span><h3>尚未建立 HDOCK 记录</h3><p>填写两个大分子组分后创建任务，并分别上传组分结构文件。</p></div>`}</div></section><section class="panel screening-rules"><h3>${icon("info", 17)} HDOCK 半自动步骤</h3><ol><li>创建大分子记录</li><li>上传组分 A 与组分 B 结构文件</li><li>研究人员自行到公共 HDOCK 提交</li><li>下载包含 model 与 score 的评分表/归档</li><li>回传 ZIP、TAR.GZ 或 TAR</li><li>系统单独解析并保存，不与小分子分数比较</li></ol></section></aside></div></div>`;
  }

  function renderHaddockPage(project) {
    if (!project.structure.id) {
      return `<div class="view-enter"><div class="page-head"><div class="page-head-copy"><p class="page-kicker">流程 03 · HADDOCK 小分子半自动</p><h1>先确认蛋白质结构</h1></div></div>${renderLockedState("尚未确认结构", "HADDOCK 材料包需要已确认结构。", "前往结构候选", "go-structure", "flask")}</div>`;
    }
    const selectedCandidates = (state.projectCandidates || []).filter((candidate) => candidate.selected && candidate.isValid);
    if (!selectedCandidates.length) {
      return `<div class="view-enter"><div class="page-head"><div class="page-head-copy"><p class="page-kicker">流程 · HADDOCK 小分子半自动</p><h1>先选择至少 1 个 DrugCLIP 回传候选</h1></div></div>${renderLockedState("尚未选择候选", "HADDOCK 每个任务只对应一个已选候选。", "前往 DrugCLIP 初筛", "go-screening", "flask")}</div>`;
    }
    const form = state.ui.haddockForm;
    if (!form.candidateId || !selectedCandidates.some((candidate) => candidate.id === form.candidateId)) {
      form.candidateId = selectedCandidates[0].id;
    }
    const jobs = state.currentHaddockJobs || [];
    const activeJob = jobs.find((job) => job.id === state.activeHaddockJobId) || jobs.find((job) => job.status === "validated") || jobs[0] || null;
    const jobCards = jobs.map((job) => {
      const meta = bridgeStatusMeta(job.status);
      return `<article class="gromacs-job-card ${job.id === activeJob?.id ? "is-active" : ""}"><div class="screening-job-head"><div><span class="screening-job-external">${escapeHtml(job.candidate?.externalCompoundId || "候选")} · HADDOCK ${escapeHtml(job.haddockVersion)}${job.externalJobId ? ` · ${escapeHtml(job.externalJobId)}` : ""}</span><h3>${escapeHtml(job.jobName)}</h3></div><span class="chip ${meta.chip}">${meta.label}</span></div>${job.status === "validated" ? `<div class="job-validation-summary">${icon("checkCircle", 16)}<span>${job.modelCount} 个模型 · 最佳 score ${job.bestScore}</span></div>` : ""}${job.status === "rejected" ? `<div class="job-validation-summary is-error">${icon("alert", 16)}<span>${escapeHtml(job.errorMessage)}</span></div>` : ""}<div class="screening-job-actions">${job.inputPackageFileId ? `<a class="btn btn-secondary btn-sm" href="/api/files/${escapeHtml(job.inputPackageFileId)}/download">${icon("download", 15)} 下载材料包</a>` : ""}<button class="btn btn-primary btn-sm" type="button" data-action="open-haddock-result-upload" data-id="${escapeHtml(job.id)}">${icon("upload", 15)} 上传 HADDOCK 结果</button>${job.status === "validated" ? `<button class="btn btn-secondary btn-sm" type="button" data-action="view-haddock-models" data-id="${escapeHtml(job.id)}">查看模型</button>` : ""}${job.resultFileId ? `<a class="btn btn-secondary btn-sm" href="/api/files/${escapeHtml(job.resultFileId)}/download">原始结果</a>` : ""}</div></article>`;
    }).join("");
    const modelsData = state.haddockModels;
    const resultPanel = modelsData
      ? `<section class="panel gromacs-result-panel"><div class="panel-header"><div><h2>HADDOCK 模型解析 · ${escapeHtml(modelsData.job.jobName)}</h2><p>${modelsData.models.length} 个模型 · 最佳 HADDOCK score ${modelsData.job.bestScore} · ${escapeHtml(modelsData.job.externalJobId || "")}</p></div><span class="chip chip-success">已校验</span></div><div class="screening-table-wrap"><table class="admet-result-table"><thead><tr><th>模型</th><th>簇</th><th>HADDOCK score</th><th>原始排名</th></tr></thead><tbody>${modelsData.models.map((model) => `<tr><td><strong>${escapeHtml(model.modelName)}</strong></td><td>${escapeHtml(model.cluster || "—")}</td><td class="num">${Number(model.score).toFixed(2)}</td><td>${model.rank}</td></tr>`).join("")}</tbody></table></div><div class="gromacs-result-body"><div class="info-banner is-warning">${icon("alert", 17)}<span><strong>评分解释边界</strong>HADDOCK score 只用于相同靶点、口袋和参数下的模型合理性排序，不等于真实结合亲和力，也不能与 HDOCK 分数比较。</span></div></div></section>`
      : "";
    return `<div class="view-enter"><div class="page-head"><div class="page-head-copy"><p class="page-kicker">流程 · HADDOCK 小分子半自动</p><h1>每个已选候选独立准备材料，人工提交后回传解析</h1><p>系统准备真实蛋白、候选 SMILES、口袋约束说明与人工清单；研究人员自行在公共 HADDOCK 逐个提交，再上传真实结果归档。</p></div><div class="page-actions"><a class="btn btn-secondary" href="https://wenmr.science.uu.nl/haddock2.4/" target="_blank" rel="noreferrer">${icon("external", 17)} 打开公共 HADDOCK</a></div></div><div class="info-banner" style="margin-bottom:18px">${icon("shield", 18)}<span><strong>半自动边界</strong>材料包不声称是已通过官方格式验证的输入文件；公共 HADDOCK 输入要求以官网当前版本为准。系统不保存密码、不自动登录。</span></div><div class="gromacs-layout"><div class="gromacs-main"><form class="panel gromacs-package-form" id="haddockJobForm"><div class="panel-header"><div><h2>准备单个候选的 HADDOCK 材料包</h2><p>每个化合物对应一个独立任务，不混装</p></div></div><div class="panel-body"><div class="screening-form-grid"><div class="field"><label for="haddockCandidate">已选候选 *</label><select id="haddockCandidate" data-ui="haddockForm.candidateId">${selectedCandidates.map((candidate) => `<option value="${escapeHtml(candidate.id)}" ${candidate.id === form.candidateId ? "selected" : ""}>${escapeHtml(candidate.externalCompoundId)} · ${escapeHtml(candidate.smiles)}</option>`).join("")}</select></div><div class="field"><label for="haddockJobName">任务名称 *</label><input id="haddockJobName" type="text" maxlength="160" value="${escapeHtml(form.jobName)}" placeholder="例如：EGFR 候选1 HADDOCK 2.4" data-ui="haddockForm.jobName" /></div><div class="field"><label for="haddockExternal">HADDOCK 任务 ID</label><input id="haddockExternal" type="text" maxlength="160" value="${escapeHtml(form.externalJobId)}" placeholder="提交后填写，可稍后上传结果" data-ui="haddockForm.externalJobId" /></div><div class="field"><label for="haddockVersion">HADDOCK 版本 *</label><select id="haddockVersion" data-ui="haddockForm.haddockVersion">${["2.4","3","待确认"].map((value)=>`<option value="${value}" ${form.haddockVersion===value?"selected":""}>${value}</option>`).join("")}</select></div><div class="field"><label for="haddockNotes">备注</label><input id="haddockNotes" type="text" maxlength="3000" value="${escapeHtml(form.notes)}" placeholder="记录参数、排队信息或专家意见" data-ui="haddockForm.notes" /></div></div><button class="btn btn-primary" type="submit">${icon("plus", 17)} 生成 HADDOCK 半自动材料包</button></div></form>${resultPanel}</div><aside class="gromacs-side"><section class="panel screening-jobs-panel"><div class="panel-header"><div><h2>HADDOCK 独立任务</h2><p>${jobs.length} 个任务 · 每个候选独立</p></div></div><div class="screening-jobs-list">${jobCards || `<div class="table-empty"><span class="table-empty-icon">${icon("flask", 23)}</span><h3>尚未准备 HADDOCK 材料</h3><p>选择一个已选候选后生成独立材料包。</p></div>`}</div></section><section class="panel screening-rules"><h3>${icon("info", 17)} HADDOCK 半自动步骤</h3><ol><li>选择一个候选生成独立材料包并下载</li><li>按公共 HADDOCK 当前版本要求人工准备输入</li><li>研究人员自行登录并逐个提交</li><li>下载完整结果归档并回传 ZIP/TAR.GZ/TAR</li><li>后端识别 model、score 与 cluster</li><li>评分只用于当前任务内比较，不代表真实亲和力</li></ol></section></aside></div></div>`;
  }

  function renderHitsPage(project) {
    const ranking = state.haddockRanking || [];
    if (!ranking.length) {
      return `<div class="view-enter"><div class="page-head"><div class="page-head-copy"><p class="page-kicker">流程 03–04 · 苗头化合物</p><h1>先完成 DrugCLIP 选候选与 HADDOCK 回传</h1><p>苗头只能从已回传 HADDOCK 结果并校验通过的已选候选中产生。</p></div></div>${renderLockedState("尚无 HADDOCK 候选排名", "请先完成 DrugCLIP 候选选择并回传至少一个 HADDOCK 结果。", "前往 HADDOCK 小分子", "go-haddock", "pocket")}</div>`;
    }
    const selected = new Set(state.hitSelection || []);
    const rows = ranking.map((item, index) => {
      const available = item.haddock.validated;
      const checked = selected.has(item.candidate.id);
      return `<tr class="${checked ? "is-selected" : ""} ${available ? "" : "is-invalid"}">
        <td class="cell-select"><input type="checkbox" data-change="hit-select" data-id="${escapeHtml(item.candidate.id)}" aria-label="选择苗头 ${escapeHtml(item.candidate.externalCompoundId)}" ${checked ? "checked" : ""} ${available ? "" : "disabled"} /></td>
        <td><strong class="num">#${index + 1}</strong></td>
        <td><strong>${escapeHtml(item.candidate.externalCompoundId)}</strong><small>${escapeHtml(item.candidate.name || "")}</small></td>
        <td><code class="smiles-cell">${escapeHtml(item.candidate.smiles)}</code></td>
        <td class="num">${item.candidate.score !== null ? Number(item.candidate.score).toFixed(4) : "—"}</td>
        <td class="num">${available ? Number(item.haddock.bestScore).toFixed(2) : "待回传"}</td>
        <td>${available ? `${item.haddock.clusterCount ?? "—"} 簇 / ${item.haddock.modelCount ?? "—"} 模型` : "—"}</td>
        <td>${item.isConfirmedHit ? `<span class="chip chip-success">已确认苗头</span>` : available ? `<span class="chip chip-outline no-dot">可人工确认</span>` : `<span class="chip chip-warning">等待 HADDOCK</span>`}</td>
      </tr>`;
    }).join("");
    const confirmed = state.currentHits || [];
    return `<div class="view-enter">
      <div class="page-head"><div class="page-head-copy"><p class="page-kicker">流程 03–04 · 苗头化合物</p><h1>按最佳 HADDOCK score 排序，人工确认 1–3 个苗头</h1><p>同一靶点、同口袋、同参数下，HADDOCK score 通常越低/越负模型越合理。系统只做排序辅助，不把 score 当作真实亲和力或实验活性。</p></div></div>
      <div class="info-banner is-warning" style="margin-bottom:18px">${icon("alert", 18)}<span><strong>人工确认规则</strong>只有 HADDOCK 结果已校验的候选才能勾选；最多 3 个。确认后 GROMACS 与 ADMETlab 只针对这些苗头开放；若已有下游任务则不能修改苗头名单。</span></div>
      <section class="panel" style="overflow:hidden;margin-bottom:20px"><div class="panel-header"><div><h2>HADDOCK 候选排名</h2><p>${ranking.length} 个已选 DrugCLIP 候选 · 已选苗头 ${selected.size} / 3</p></div><button class="btn btn-primary" type="button" data-action="confirm-hits" ${selected.size < 1 || selected.size > 3 ? "disabled" : ""}>${icon("checkCircle", 17)} 确认为苗头（1–3）</button></div><div class="screening-table-wrap"><table class="screening-candidate-table"><thead><tr><th><span class="sr-only">选择</span></th><th>排序</th><th>候选</th><th>SMILES</th><th>DrugCLIP score</th><th>最佳 HADDOCK score</th><th>HADDOCK 模型</th><th>状态</th></tr></thead><tbody>${rows}</tbody></table></div></section>
      ${confirmed.length ? `<section class="panel target-snapshot"><div class="snapshot-head"><div><h2>当前已确认苗头（${confirmed.length} / 3）</h2><p>以下化合物将作为 GROMACS 与 ADMETlab 的输入；按最佳 HADDOCK score 排序</p></div><span class="chip chip-success">已确认</span></div><div class="residue-box" style="margin-top:14px">${confirmed.map((hit) => `<div style="padding:6px 0"><strong>#${hit.ranking} ${escapeHtml(hit.candidate.externalCompoundId)}</strong> · HADDOCK ${Number(hit.haddockBestScore).toFixed(2)} · DrugCLIP ${hit.drugclipScore !== null ? Number(hit.drugclipScore).toFixed(4) : "—"} · ${escapeHtml(hit.candidate.smiles)}</div>`).join("")}</div></section>` : ""}
    </div>`;
  }

  function renderFilesPage(project) {
    const categories = {
      structure: "结构文件",
      pocket: "口袋依据",
      candidate: "候选资料",
      docking: "对接材料",
      drugclip_input: "DrugCLIP 输入材料",
      drugclip_export: "DrugCLIP 导出结果",
      report: "报告附件",
      other: "其他文件",
    };
    const rows = state.currentFiles
      .map((file) => {
        const canDelete = !state.publicMode && (file.uploadedBy.id === state.user.id || state.user.role === "expert_admin");
        return `<tr>
          <td><span class="file-name">${escapeHtml(file.originalName)}</span><span class="file-hash">SHA-256 ${escapeHtml(file.sha256.slice(0, 20))}…</span></td>
          <td><span class="chip chip-outline no-dot">${escapeHtml(file.categoryLabel || categories[file.category] || file.category)}</span></td>
          <td class="file-size">${formatBytes(file.size)}</td>
          <td>${escapeHtml(file.uploadedBy.displayName)}</td>
          <td class="file-size">${formatDateTime(file.createdAt)}</td>
          <td><div class="file-actions"><a class="btn btn-secondary btn-sm" href="${escapeHtml(file.downloadUrl)}">${icon("download", 15)} 下载</a>${canDelete ? `<button class="btn btn-danger btn-sm" type="button" data-action="ask-delete-file" data-id="${escapeHtml(file.id)}">${icon("trash", 15)} 删除</button>` : ""}</div></td>
        </tr>`;
      })
      .join("");
    return `<div class="view-enter">
      <div class="page-head"><div class="page-head-copy"><p class="page-kicker">项目文件</p><h1>上传并持久化真实项目材料</h1><p>文件写入服务器本地数据目录，数据库保存分类、大小、SHA-256、上传人、时间与下载索引。单个文件上限 50 MB。</p></div></div>
      <section class="panel upload-panel" aria-labelledby="uploadTitle"><div class="section-title-row" style="margin-top:0"><div><h2 id="uploadTitle">上传新文件</h2><p>结构文件、口袋依据、文献附件或其他真实研究材料</p></div></div><form class="upload-form" id="uploadForm"><div class="field"><label for="fileCategory">文件分类</label><select id="fileCategory"><option value="structure">结构文件</option><option value="pocket">口袋依据</option><option value="candidate">候选资料</option><option value="docking">对接材料</option><option value="report">报告附件</option><option value="other">其他文件</option></select></div><div class="field"><label for="fileInput">本地文件</label><div class="file-input-wrap"><span id="fileInputLabel">${escapeHtml(state.ui.selectedFileName || "点击选择文件（最大 50 MB）")}</span><input id="fileInput" type="file" data-change="file-input" /></div></div><button class="btn btn-primary" type="submit" id="uploadSubmit">${icon("upload", 17)} 上传到项目</button></form></section>
      <section class="panel" style="margin-top:20px;overflow:hidden" aria-labelledby="fileListTitle"><div class="panel-header"><div><h2 id="fileListTitle">项目文件</h2><p>真实文件 ${state.currentFiles.length} 个 · ${state.publicMode ? "公开模式可上传与下载，禁止匿名删除" : "下载与删除操作均需登录"}</p></div></div>${
        state.currentFiles.length
          ? `<div class="file-table-wrap"><table class="file-table"><thead><tr><th>文件名 / 哈希</th><th>分类</th><th>大小</th><th>上传人</th><th>上传时间</th><th>操作</th></tr></thead><tbody>${rows}</tbody></table></div>`
          : `<div class="table-empty"><span class="table-empty-icon">${icon("folder", 23)}</span><h3>项目中还没有文件</h3><p>上传结构核对记录、文献、口袋依据或报告附件，文件会真实保存到数据目录。</p></div>`
      }</section>
    </div>`;
  }

  function renderReportPage(report) {
    const project = report.project;
    const structure = report.confirmedStructure;
    const pocket = project.pocket;
    const connected = report.integrations.filter((item) => item.status === "connected");
    const manual = report.integrations.filter((item) => item.status === "manual_bridge");
    const blocked = report.integrations.filter((item) => item.status === "not_configured");
    const screeningJobs = report.screeningJobs || [];
    const selectedCandidates = (report.candidates || []).filter((item) => item.selected);
    const pocketPredictionJobs = report.pocketPredictionJobs || [];
    const gromacsJobs = report.gromacsJobs || [];
    const admetJobs = report.admetJobs || [];
    const hdockJobs = report.hdockJobs || [];
    const haddockJobs = report.haddockJobs || [];
    const confirmedHits = report.hits || [];
    const haddockRanking = report.haddockRanking || [];
    const screeningRows = screeningJobs.length
      ? `<div class="report-table-wrap"><table class="report-table"><thead><tr><th>任务 / 外部 ID</th><th>分子库 / 模型</th><th>状态</th><th>导出文件</th><th>有效行</th><th>SHA-256</th></tr></thead><tbody>${screeningJobs
          .map(
            (job) => `<tr><td><strong>${escapeHtml(job.jobName)}</strong>${escapeHtml(job.externalJobId)}</td><td>${escapeHtml(job.moleculeLibrary)}<br/>${escapeHtml(job.screeningModel)} · Top-K ${job.topK ?? "—"}</td><td>${escapeHtml(screeningStatusMeta(job.status).label)}</td><td>${escapeHtml(job.exportFileName || "尚未回传")}</td><td>${job.status === "validated" ? `${job.validRowCount} / ${job.rowCount}` : "—"}</td><td><span class="num">${job.exportSha256 ? `${escapeHtml(job.exportSha256.slice(0, 16))}…` : "—"}</span></td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : `<div class="live-report-empty">尚未记录 DrugCLIP 人工任务，未包含 GenomeScreenDB 初筛结果。</div>`;
    const selectedRows = selectedCandidates.length
      ? `<div class="report-table-wrap"><table class="report-table"><thead><tr><th>排名</th><th>化合物</th><th>分子库</th><th>DrugCLIP score</th><th>Vina</th><th>SMILES</th></tr></thead><tbody>${selectedCandidates
          .map(
            (candidate) => `<tr><td>${candidate.rank}</td><td><strong>${escapeHtml(candidate.externalCompoundId)}</strong></td><td>${escapeHtml(candidate.libraryName || "—")}</td><td>${Number(candidate.score).toFixed(4)}</td><td>${candidate.vinaDockingScore !== null && candidate.vinaDockingScore !== undefined ? Number(candidate.vinaDockingScore).toFixed(2) : "—"}</td><td><span class="num">${escapeHtml(candidate.smiles)}</span></td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : `<div class="live-report-empty">尚未从 DrugCLIP 回传结果中选择候选。</div>`;
    const pocketPredictionRows = pocketPredictionJobs.length
      ? `<div class="report-table-wrap"><table class="report-table"><thead><tr><th>工具</th><th>状态</th><th>口袋数</th><th>输出文件</th><th>SHA-256</th><th>操作人 / 时间</th></tr></thead><tbody>${pocketPredictionJobs
          .map(
            (job) => `<tr><td><strong>${escapeHtml(job.tool === "p2rank" ? "P2Rank" : "fpocket")}</strong></td><td>${escapeHtml(predictionStatusMeta(job.status).label)}</td><td>${job.pocketCount ?? "—"}</td><td>${escapeHtml(job.outputFileName || "尚未回传")}</td><td><span class="num">${job.outputSha256 ? `${escapeHtml(job.outputSha256.slice(0, 16))}…` : "—"}</span></td><td>${escapeHtml(job.createdBy.displayName)} · ${formatDateTime(job.createdAt)}</td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : `<div class="live-report-empty">尚未记录 fpocket / P2Rank 半自动口袋预测。</div>`;
    const gromacsRows = gromacsJobs.length
      ? `<div class="report-table-wrap"><table class="report-table"><thead><tr><th>任务 / 候选</th><th>状态</th><th>GROMACS 版本</th><th>RMSD / RMSF / Rg</th><th>结果文件</th><th>SHA-256</th></tr></thead><tbody>${gromacsJobs
          .map((job) => {
            const metrics = job.summary?.metrics || {};
            return `<tr><td><strong>${escapeHtml(job.jobName)}</strong>${escapeHtml(job.candidate?.externalCompoundId || "—")} · ${escapeHtml(job.templateVersion)}</td><td>${escapeHtml(gromacsStatusMeta(job.status).label)}</td><td>${escapeHtml(job.toolVersion || "—")}</td><td>${metrics.rmsdMeanTail !== null && metrics.rmsdMeanTail !== undefined ? `${Number(metrics.rmsdMeanTail).toFixed(2)} ${escapeHtml(metrics.rmsdUnit || "")}` : "—"} / ${metrics.rmsfMean !== null && metrics.rmsfMean !== undefined ? Number(metrics.rmsfMean).toFixed(2) : "—"} / ${metrics.gyrationMean !== null && metrics.gyrationMean !== undefined ? Number(metrics.gyrationMean).toFixed(2) : "—"}</td><td>${escapeHtml(job.resultFileName || "尚未回传")}</td><td><span class="num">${job.resultSha256 ? `${escapeHtml(job.resultSha256.slice(0, 16))}…` : "—"}</span></td></tr>`;
          })
          .join("")}</tbody></table></div>`
      : `<div class="live-report-empty">尚未回传 GROMACS 半自动结果。</div>`;
    const admetRows = admetJobs.length
      ? `<div class="report-table-wrap"><table class="report-table"><thead><tr><th>任务</th><th>状态</th><th>回传行 / 匹配</th><th>结果文件</th><th>SHA-256</th></tr></thead><tbody>${admetJobs.map((job) => `<tr><td><strong>${escapeHtml(job.jobName)}</strong></td><td>${escapeHtml(bridgeStatusMeta(job.status).label)}</td><td>${job.rowCount ?? "—"} / ${job.matchedCount ?? "—"}</td><td>${escapeHtml(job.resultFileName || "尚未回传")}</td><td><span class="num">${job.resultSha256 ? `${escapeHtml(job.resultSha256.slice(0, 16))}…` : "—"}</span></td></tr>`).join("")}</tbody></table></div>`
      : `<div class="live-report-empty">尚未回传 ADMETlab 结果。</div>`;
    const hdockRows = hdockJobs.length
      ? `<div class="report-table-wrap"><table class="report-table"><thead><tr><th>任务 / 类型</th><th>组分</th><th>状态</th><th>模型数</th><th>最佳 Score</th><th>SHA-256</th></tr></thead><tbody>${hdockJobs.map((job) => `<tr><td><strong>${escapeHtml(job.jobName)}</strong>${escapeHtml(job.dockingMode)}</td><td>${escapeHtml(job.componentAName)} × ${escapeHtml(job.componentBName)}</td><td>${escapeHtml(bridgeStatusMeta(job.status).label)}</td><td>${job.modelCount ?? "—"}</td><td>${job.topScore ?? "—"}</td><td><span class="num">${job.resultSha256 ? `${escapeHtml(job.resultSha256.slice(0, 16))}…` : "—"}</span></td></tr>`).join("")}</tbody></table></div>`
      : `<div class="live-report-empty">尚未回传 HDOCK 大分子结果。</div>`;
    const haddockRows = haddockJobs.length
      ? `<div class="report-table-wrap"><table class="report-table"><thead><tr><th>任务 / 候选</th><th>版本 / 外部 ID</th><th>状态</th><th>模型数</th><th>最佳 Score</th><th>SHA-256</th></tr></thead><tbody>${haddockJobs.map((job) => `<tr><td><strong>${escapeHtml(job.jobName)}</strong>${escapeHtml(job.candidate?.externalCompoundId || "")}</td><td>${escapeHtml(job.haddockVersion)}${job.externalJobId ? ` · ${escapeHtml(job.externalJobId)}` : ""}</td><td>${escapeHtml(bridgeStatusMeta(job.status).label)}</td><td>${job.modelCount ?? "—"}</td><td>${job.bestScore ?? "—"}</td><td><span class="num">${job.resultSha256 ? `${escapeHtml(job.resultSha256.slice(0, 16))}…` : "—"}</span></td></tr>`).join("")}</tbody></table></div>`
      : `<div class="live-report-empty">尚未回传 HADDOCK 小分子结果。</div>`;
    const haddockRankingRows = haddockRanking.length
      ? `<div class="report-table-wrap"><table class="report-table"><thead><tr><th>排序</th><th>候选</th><th>DrugCLIP</th><th>最佳 HADDOCK</th><th>模型 / 簇</th><th>苗头状态</th></tr></thead><tbody>${haddockRanking.map((item, index) => `<tr><td>#${index + 1}</td><td><strong>${escapeHtml(item.candidate.externalCompoundId)}</strong>${escapeHtml(item.candidate.smiles)}</td><td>${item.candidate.score !== null ? Number(item.candidate.score).toFixed(4) : "—"}</td><td>${item.haddock.validated ? Number(item.haddock.bestScore).toFixed(2) : "待回传"}</td><td>${item.haddock.validated ? `${item.haddock.modelCount ?? "—"} / ${item.haddock.clusterCount ?? "—"}` : "—"}</td><td>${item.isConfirmedHit ? "已确认苗头" : item.haddock.validated ? "可确认" : "等待 HADDOCK"}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="live-report-empty">尚无 HADDOCK 候选排名。</div>`;
    const hitSummary = confirmedHits.length
      ? `<div class="report-callout"><strong>最终苗头化合物（${confirmedHits.length}/3）：</strong>${confirmedHits.map((hit) => `#${hit.ranking} ${escapeHtml(hit.candidate.externalCompoundId)}（HADDOCK ${Number(hit.haddockBestScore).toFixed(2)}）`).join("；")}。已由 ${escapeHtml(confirmedHits[0].confirmedBy.displayName)} 确认。</div>`
      : `<div class="live-report-empty">尚未人工确认苗头化合物。</div>`;
    const fileRows = report.files.length
      ? `<div class="report-table-wrap"><table class="report-table"><thead><tr><th>文件</th><th>分类</th><th>大小</th><th>上传人 / 时间</th><th>SHA-256</th></tr></thead><tbody>${report.files
          .map(
            (file) => `<tr><td><strong>${escapeHtml(file.originalName)}</strong></td><td>${escapeHtml(file.categoryLabel)}</td><td>${formatBytes(file.size)}</td><td>${escapeHtml(file.uploadedBy.displayName)} · ${formatDateTime(file.createdAt)}</td><td><span class="num">${escapeHtml(file.sha256.slice(0, 16))}…</span></td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : `<div class="live-report-empty">项目中尚未上传任何文件。</div>`;
    const auditRows = report.audit
      .slice(0, 12)
      .map((item) => `<tr><td>${formatDateTime(item.createdAt)}</td><td>${escapeHtml(item.user?.displayName || "系统")}</td><td><strong>${escapeHtml(AUDIT_LABELS[item.action] || item.action)}</strong></td><td>${escapeHtml(auditDetailText(item) || "—")}</td></tr>`)
      .join("");
    const checklist = [
      ["靶点来自 UniProt 实时记录", Boolean(project.target.accession)],
      ["蛋白质结构已人工确认", Boolean(structure)],
      ["DrugCLIP 人工任务已记录", screeningJobs.length > 0],
      ["DrugCLIP 回传结果已校验", screeningJobs.some((item) => item.status === "validated")],
      ["已选择真实回传候选", selectedCandidates.length > 0],
      ["HADDOCK 半自动结果已校验", haddockJobs.some((item) => item.status === "validated")],
      ["已人工确认 1–3 个苗头", confirmedHits.length >= 1 && confirmedHits.length <= 3],
      ["GROMACS 苗头结果已校验", confirmedHits.length > 0 && gromacsJobs.filter((item) => item.status === "validated").length >= confirmedHits.length],
      ["ADMETlab 苗头结果已校验", confirmedHits.length > 0 && admetJobs.filter((item) => item.status === "validated").length >= confirmedHits.length],
      ["项目文件已持久化", report.files.length > 0],
    ];
    return `<div class="view-enter">
      <div class="page-head"><div class="page-head-copy"><p class="page-kicker">真实研究档案</p><h1>汇总真实公开数据、人工回传与半自动计算结果</h1><p>主流程按“结构 → DrugCLIP → HADDOCK → 苗头 → GROMACS → ADMETlab”汇总；口袋预测与 HDOCK 作为可选/独立路线保留。</p></div><div class="page-actions"><button class="btn btn-secondary" type="button" data-action="export-report-json">${icon("download", 17)} 导出 JSON 快照</button><button class="btn btn-primary" type="button" data-action="print-report">${icon("file", 17)} 打印 / 保存 PDF</button></div></div>
      <div class="report-layout">
        <article class="report-paper live-report-paper" id="reportPaper" aria-label="真实研究档案报告">
          <header class="report-cover"><div class="report-overline"><span>筛研 · 内部研究证据报告</span><span>DOC-${escapeHtml(project.code)}</span></div><h2 class="report-document-title">${escapeHtml(project.name)}</h2><p>结构、DrugCLIP、HADDOCK、苗头、GROMACS 与 ADMETlab 阶段报告</p><dl class="report-meta"><div><dt>项目编号</dt><dd>${escapeHtml(project.code)}</dd></div><div><dt>报告状态</dt><dd>真实证据与半自动计算记录</dd></div><div><dt>靶点 / 物种</dt><dd>${escapeHtml(project.target.gene || project.target.accession)} · ${escapeHtml(project.target.organism)}</dd></div><div><dt>生成时间</dt><dd>${formatDateTime(report.generatedAt)}</dd></div><div><dt>生成人</dt><dd>${escapeHtml(report.generatedBy.displayName)}（${escapeHtml(report.generatedBy.username)}）</dd></div><div><dt>数据库</dt><dd>SQLite + 本地文件存储</dd></div></dl></header>
          <div class="report-notice">${icon("lock", 17)}<span>${escapeHtml(report.notice)}</span></div>
          <section class="report-section"><h2><span>01</span> 真实靶点与已确认结构</h2><dl class="report-facts"><div><dt>靶点名称</dt><dd>${escapeHtml(project.target.name)}</dd></div><div><dt>基因</dt><dd>${escapeHtml(project.target.gene || "未注释")}</dd></div><div><dt>UniProt</dt><dd>${escapeHtml(project.target.accession)}</dd></div><div><dt>序列长度</dt><dd>${project.target.length ? `${project.target.length} aa` : "未提供"}</dd></div><div><dt>确认结构</dt><dd>${structure ? escapeHtml(structure.id) : "尚未确认"}</dd></div><div><dt>结构来源</dt><dd>${structure ? escapeHtml(structure.source) : "—"}</dd></div><div><dt>方法 / 分辨率</dt><dd>${structure ? `${escapeHtml(structure.method)} · ${escapeHtml(structure.resolution)}` : "—"}</dd></div><div><dt>确认人 / 时间</dt><dd>${structure ? `${escapeHtml(project.structure.confirmedBy?.displayName || "")} · ${formatDateTime(project.structure.confirmedAt)}` : "—"}</dd></div></dl>${structure ? `<p><strong>结构标题：</strong>${escapeHtml(structure.title)}。${escapeHtml(structure.note)}</p><p><strong>原始来源：</strong><a class="link" href="${escapeHtml(structure.url)}" target="_blank" rel="noreferrer">${escapeHtml(structure.url)}</a>（打印版保留链接文本）。</p>` : `<div class="live-report-empty">尚未确认结构，报告不包含结构结论。</div>`}</section>
          <section class="report-section"><h2><span>02</span> 可选口袋信息（非主流程前置）</h2>${pocket.confirmedAt ? `<dl class="report-facts"><div><dt>口袋名称</dt><dd>${escapeHtml(pocket.label)}</dd></div><div><dt>确认来源</dt><dd>${escapeHtml(pocket.source === "p2rank" ? "P2Rank 半自动预测" : pocket.source === "fpocket" ? "fpocket 半自动预测" : "人工记录（manual_record）")}</dd></div><div><dt>确认人</dt><dd>${escapeHtml(pocket.confirmedBy?.displayName || "")}</dd></div><div><dt>确认时间</dt><dd>${formatDateTime(pocket.confirmedAt)}</dd></div></dl><p><strong>关键残基：</strong>${escapeHtml(pocket.residues)}</p>${pocket.note ? `<div class="report-callout"><strong>确认依据与备注：</strong>${escapeHtml(pocket.note)}</div>` : ""}` : `<div class="live-report-empty">未指定可选口袋信息；不阻塞 DrugCLIP 初筛主流程。</div>`}</section>
          <section class="report-section"><h2><span>03</span> 已上传项目文件</h2>${fileRows}</section>
          <section class="report-section"><h2><span>04</span> GenomeScreenDB · DrugCLIP 人工回传</h2><p>该项目通过 DrugCLIP 官方网页由研究人员自行登录、提交 Drug The Whole Genome 任务并回传导出文件。本系统不保存 DrugCLIP 凭据，也不调用其私有接口。原始导出文件、任务 ID、模型、Top-K、SHA-256 与解析结果如下。</p>${screeningRows}<h2 style="font-size:14px;margin-top:16px"><span>4.1</span> 已选后续候选（${selectedCandidates.length} / 10）</h2>${selectedRows}<p>DrugCLIP score 与 Vina score 均来自用户回传的真实导出文件，仅作为计算预测排序参考，不代表实验活性。</p></section>
          <section class="report-section"><h2><span>05</span> HADDOCK 对接、苗头确认与 GROMACS</h2><h2 style="font-size:14px;margin-top:14px"><span>5.1</span> HADDOCK 候选排名</h2><p>每个已选 DrugCLIP 候选独立回传 HADDOCK 结果；同一靶点同参数下按最佳 HADDOCK score 排序，越低/越负通常越合理，不代表真实亲和力。</p>${haddockRankingRows}<h2 style="font-size:14px;margin-top:16px"><span>5.2</span> 人工确认苗头（1–3）</h2>${hitSummary}<h2 style="font-size:14px;margin-top:16px"><span>5.3</span> HADDOCK 原始任务</h2>${haddockRows}<h2 style="font-size:14px;margin-top:16px"><span>5.4</span> 苗头 GROMACS 结果</h2><p>GROMACS 仅针对已确认苗头；结果归档来自课题组 Linux 计算器，系统保存版本、阶段、哈希与真实 XVG 解析曲线。</p>${gromacsRows}</section>
          <section class="report-section"><h2><span>06</span> ADMETlab 评价与可选独立路线</h2><h2 style="font-size:14px;margin-top:14px"><span>6.1</span> ADMETlab 3.0</h2><p>GROMACS 后仅针对已确认苗头导出 SMILES，研究人员在 ADMETlab 官网运行并回传真实预测表；系统按编号/SMILES 合并并保留未匹配行。</p>${admetRows}<h2 style="font-size:14px;margin-top:16px"><span>6.2</span> 可选口袋工具 fpocket / P2Rank</h2><p>口袋预测为可选工具，不再是 DrugCLIP 前置步骤；输出解析后由研究人员确认。</p>${pocketPredictionRows}<h2 style="font-size:14px;margin-top:16px"><span>6.3</span> HDOCK 独立大分子路线</h2><p>HDOCK 不处理 DrugCLIP 普通小分子；仅作为蛋白–蛋白、蛋白–DNA/RNA 独立路线，不与小分子分数比较。</p>${hdockRows}</section>
          <section class="report-section"><h2><span>07</span> 数据源与计算模块边界</h2><dl class="report-facts"><div><dt>已连接公开数据源</dt><dd>${escapeHtml(connected.map((item) => item.name).join("、"))}</dd></div><div><dt>半自动人工桥接</dt><dd>${escapeHtml(manual.map((item) => item.name).join("、") || "—")}</dd></div><div><dt>仍未接入模块</dt><dd>${escapeHtml(blocked.map((item) => item.name).join("、") || "无")}</dd></div><div><dt>当前定位</dt><dd>真实证据、人工回传与半自动结果记录</dd></div></dl><p>半自动模块均由外部真实工具或官网产生结果，系统只负责材料准备、校验、解析、归档与报告；不会自动调用私有接口。</p></section>
          <section class="report-section"><h2><span>08</span> 真实审计轨迹</h2><div class="report-table-wrap"><table class="report-table"><thead><tr><th>时间</th><th>操作人</th><th>动作</th><th>对象 / 摘要</th></tr></thead><tbody>${auditRows || `<tr><td colspan="4">暂无审计记录</td></tr>`}</tbody></table></div></section>
          <section class="report-section"><h2><span>09</span> 当前限制</h2><ul><li>本报告是课题组内部真实证据快照，不是生物实验证明或完整虚拟筛选报告。</li><li>结构候选来自公开数据源实时元数据；分辨率与预测模型均不能替代人工适用性判断。</li><li>口袋预测来自 fpocket / P2Rank 输出或人工记录；工具参数与排名参考意义需由研究人员判断。</li><li>GenomeScreenDB 结果来自用户在 DrugCLIP 官网自行提交并回传的导出文件；其数据版本、任务日期与导出文件哈希需随报告一并保留。</li><li>GROMACS 半自动草案包仅供 Linux 验证；力场、配体拓扑、时长、重复次数与分析方案需由专家确认。</li><li>ADMET、HADDOCK 与 HDOCK 结果来自用户回传的真实外部结果文件；解析字段需在真实样本验证后由研究人员确认，ADMET 与对接预测不能替代实验。</li></ul></section>
          <footer class="report-sign"><div><strong>报告生成</strong>${formatDateTime(report.generatedAt)} · ${escapeHtml(report.generatedBy.displayName)}</div><div><strong>系统定位</strong>课题内部真实证据记录 · 未接入计算模块不产生结论</div></footer>
        </article>
        <aside class="panel report-tools" aria-labelledby="reportToolsTitle"><div class="panel-header"><div><h2 id="reportToolsTitle">报告与证据</h2><p>真实快照与导出</p></div></div><div class="report-tools-body"><div class="tool-status"><span class="tool-status-icon">${icon("database", 18)}</span><span><strong>真实证据记录</strong><small>由内部 SQLite、公开数据快照与上传文件索引生成。</small></span></div><div class="export-stack"><button class="btn btn-primary btn-block" type="button" data-action="print-report">${icon("download", 17)} 导出 PDF / 打印</button><button class="btn btn-secondary btn-block" type="button" data-action="export-report-json">${icon("file", 17)} 导出 JSON 快照</button><button class="btn btn-secondary btn-block" type="button" disabled title="需要接入 GenomeScreenDB 与真实候选数据后可导出">${icon("layers", 17)} 导出 SDF（未接入）</button></div><div class="export-note">PDF 由浏览器打印样式生成。JSON 包含当前报告接口返回的真实快照，不包含虚构计算数值。</div><div class="report-completeness"><div class="subsection-label" style="margin-top:0">证据完整性</div><ul class="complete-list">${checklist.map(([label, done]) => `<li class="${done ? "is-done" : ""}"><span class="complete-mark">${done ? "✓" : ""}</span>${label}</li>`).join("")}</ul></div></div></aside>
      </div>
    </div>`;
  }

  function renderBoundariesPage() {
    const live = state.integrations.filter((item) => item.status === "connected");
    const manual = state.integrations.filter((item) => item.status === "manual_bridge");
    const blocked = state.integrations.filter((item) => item.status === "not_configured");
    const card = (item) => {
      const isLive = item.status === "connected";
      const isManual = item.status === "manual_bridge";
      const label = isLive ? "真实已连接" : isManual ? "半自动人工桥接" : "未接入";
      const chip = isLive ? "chip-success" : isManual ? "chip-outline no-dot" : "chip-warning";
      const cardClass = isLive ? "is-live" : isManual ? "is-manual" : "is-blocked";
      const small = isLive
        ? "由后端实时请求官方 API"
        : isManual
          ? "系统准备材料与校验回传；用户自行登录官网，不调用私有接口"
          : "后端边界接口返回 HTTP 423 与未配置状态";
      return `<article class="boundary-card ${cardClass}"><div class="boundary-card-head"><h2>${escapeHtml(item.name)}</h2><span class="chip ${chip}">${label}</span></div><p>${escapeHtml(item.description)}</p><div class="boundary-card-foot"><small>${small}</small>${item.sourceUrl ? `<a class="link" href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noreferrer">官方来源 ${icon("external", 15)}</a>` : `<button class="btn btn-secondary btn-sm" type="button" data-action="navigate-to" data-hash="#/overview">返回项目</button>`}</div></article>`;
    };
    return `<div class="view-enter">
      <div class="page-head"><div class="page-head-copy"><p class="page-kicker">真实状态边界</p><h1>哪些模块公开直连，哪些需要人工桥接</h1><p>公开数据由后端实时请求官方 API；其余模块均由研究人员在外部工具或官网真实运行并回传结果，系统不生成演示数值。</p></div><div class="page-actions"><button class="btn btn-secondary" type="button" data-action="refresh-boundaries">${icon("refresh", 17)} 刷新状态</button></div></div>
      <div class="info-banner" style="margin-bottom:18px">${icon("shield", 18)}<span><strong>真实边界由后端与人工流程共同保证</strong>DrugCLIP、fpocket/P2Rank、ADMETlab、HADDOCK、HDOCK 与 GROMACS 均使用半自动人工桥接：不保存外部密码、不调用私有接口，只校验并解析用户主动回传的真实材料或结果。</span></div>
      <div class="section-title-row" style="margin-top:0"><div><h2>公开数据源 · 已连接</h2><p>${live.length} 个模块</p></div></div><div class="boundary-grid">${live.map(card).join("")}</div>
      <div class="section-title-row"><div><h2>筛选、预测与计算 · 半自动可用</h2><p>${manual.length} 个模块，需要研究人员在官方网页、外部工具或 Linux 上真实运行</p></div></div><div class="boundary-grid">${manual.map(card).join("")}</div>
      ${blocked.length ? `<div class="section-title-row"><div><h2>未接入模块</h2><p>${blocked.length} 个模块，等待资源与接口确认</p></div></div><div class="boundary-grid">${blocked.map(card).join("")}</div>` : ""}
    </div>`;
  }

  function renderUsersPage() {
    if (state.publicMode) {
      return `<div class="view-enter"><div class="page-head"><div class="page-head-copy"><p class="page-kicker">访问控制</p><h1>公开模式已关闭账号与角色管理</h1></div></div>${renderLockedState("当前无需登录即可使用", "公开模式不创建初始登录账号，也不会向访问者开放用户管理。若需恢复内部账号模式，请在服务器设置 SHAIYAN_PUBLIC_ACCESS=0。", "返回项目总览", "go-overview", "globe")}</div>`;
    }
    if (state.user.role !== "expert_admin") {
      return `<div class="view-enter"><div class="page-head"><div class="page-head-copy"><p class="page-kicker">访问控制</p><h1>用户管理需要专家/管理员角色</h1></div></div>${renderLockedState("当前账号无权管理用户", "普通研究人员不能创建账号、修改角色或停用其他成员。该边界由后端强制检查。", "返回项目总览", "go-overview", "shield")}</div>`;
    }
    const rows = state.users
      .map((user) => {
        const self = user.id === state.user.id;
        return `<tr><td><strong>${escapeHtml(user.displayName)}</strong><br/><span class="text-muted">@${escapeHtml(user.username)}</span></td><td>${escapeHtml(user.email || "—")}</td><td class="user-role-cell"><strong>${escapeHtml(user.roleLabel || roleLabel(user.role))}</strong><small>${escapeHtml(user.role)}</small></td><td><span class="chip ${user.active ? "chip-success" : "chip-neutral"}">${user.active ? "启用" : "已停用"}</span></td><td>${formatDateTime(user.lastLoginAt)}</td><td>${formatDate(user.createdAt)}</td><td><div class="user-actions">${self ? `<span class="chip chip-outline no-dot">当前账号</span>` : `<button class="btn btn-secondary btn-sm" type="button" data-action="toggle-user-role" data-id="${escapeHtml(user.id)}">${icon("shield", 15)} ${user.role === "expert_admin" ? "设为研究人员" : "设为专家/管理员"}</button><button class="btn ${user.active ? "btn-danger" : "btn-secondary"} btn-sm" type="button" data-action="toggle-user-active" data-id="${escapeHtml(user.id)}">${user.active ? "停用账号" : "启用账号"}</button>`}</div></td></tr>`;
      })
      .join("");
    return `<div class="view-enter">
      <div class="page-head"><div class="page-head-copy"><p class="page-kicker">用户管理</p><h1>课题组内部账号与角色</h1><p>首版不开放公开注册。管理员在此创建账号；研究人员与专家/管理员权限由后端强制检查。</p></div><div class="page-actions"><button class="btn btn-primary" type="button" data-action="open-new-user">${icon("plus", 17)} 新建内部账号</button></div></div>
      <div class="info-banner" style="margin-bottom:18px">${icon("shield", 18)}<span><strong>角色边界</strong>普通研究人员可以创建项目、确认绿灯实验结构、记录口袋、上传文件和查看报告；黄灯/预测结构确认与用户管理仅限专家/管理员。</span></div>
      <section class="panel" style="overflow:hidden"><div class="panel-header"><div><h2>内部账号</h2><p>${state.users.length} 个账号 · 密码只保存 scrypt 哈希</p></div></div><div class="file-table-wrap"><table class="user-table"><thead><tr><th>用户</th><th>邮箱</th><th>角色</th><th>状态</th><th>最近登录</th><th>创建日期</th><th>操作</th></tr></thead><tbody>${rows}</tbody></table></div></section>
    </div>`;
  }

  function renderNewProjectModal() {
    const form = state.ui.newProject;
    const candidate = form.candidates[form.selectedIndex] || null;
    const candidateList = form.candidates.length
      ? `<div class="target-results" role="radiogroup" aria-label="选择匹配的公开靶点">${form.candidates
          .map(
            (item, index) => `<label class="target-option ${index === form.selectedIndex ? "is-selected" : ""}"><input type="radio" name="targetCandidate" value="${index}" data-change="target-candidate" ${index === form.selectedIndex ? "checked" : ""} /><span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.gene || "无基因名")} · ${escapeHtml(item.organism)} · UniProt ${escapeHtml(item.accession)}${item.pdbCount ? ` · ${item.pdbCount} 条 PDB 引用` : ""}</small><span>${item.length ? `${item.length} aa` : ""}${item.reviewed ? " · Reviewed (Swiss-Prot)" : " · UniProtKB"}${item.matchedPdb ? ` · 由 PDB ${escapeHtml(item.matchedPdb)} 反查` : ""}</span></span></label>`,
          )
          .join("")}</div>`
      : "";
    return `<div class="modal is-wide" role="dialog" aria-modal="true" aria-labelledby="newProjectTitle">
      <div class="modal-header"><div><h2 id="newProjectTitle">新建真实研究项目</h2><p>查询 UniProt、PDB 编号并保存真实公开靶点快照</p></div><button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="关闭弹窗">${icon("x", 20)}</button></div>
      <form id="newProjectSearchForm">
        <div class="modal-body">
          ${state.ui.modalError ? `<div class="info-banner is-danger" role="alert" style="margin-bottom:14px">${icon("alert", 18)}<span>${escapeHtml(state.ui.modalError)}</span></div>` : ""}
          <div class="field"><label for="targetQuery">蛋白名称、基因、UniProt 或 PDB 编号 *</label><div style="display:flex;gap:8px"><input id="targetQuery" type="text" value="${escapeHtml(form.query)}" placeholder="例如 P00533、EGFR 或 1M17" autocomplete="off" data-ui="newProject.query" style="flex:1" /><button class="btn btn-primary" type="submit" ${form.loading ? "disabled" : ""}>${form.loading ? '<span class="spinner"></span> 查询中' : `${icon("search", 17)} 查询公开数据`}</button></div><p class="field-hint">后端将实时请求 UniProt REST；输入 4 位 PDB 编号时会先通过 RCSB 获取结构并反查关联 UniProt。</p></div>
          ${form.loading ? `<div class="modal-loading-row"><span class="spinner"></span><span>正在连接 UniProt / RCSB PDB，请稍候…</span></div>` : ""}
          ${form.error ? `<div class="info-banner is-danger" role="alert">${icon("alert", 18)}<span>${escapeHtml(form.error)}</span></div>` : ""}
          ${candidateList}
          ${candidate ? `<div class="field" style="margin-top:16px"><label for="newProjectName">项目名称 *</label><input id="newProjectName" type="text" maxlength="120" value="${escapeHtml(form.projectName)}" data-ui="newProject.projectName" /><p class="field-hint">创建后后端会再次按 UniProt ${escapeHtml(candidate.accession)} 拉取并保存靶点快照。</p></div>` : ""}
        </div>
        <div class="modal-footer"><button class="btn btn-secondary" type="button" data-action="close-modal" ${state.ui.modalBusy ? "disabled" : ""}>取消</button><button class="btn btn-primary" type="button" data-action="create-project" ${candidate && form.projectName.trim() && !state.ui.modalBusy ? "" : "disabled"}>${state.ui.modalBusy ? '<span class="spinner"></span> 正在创建' : `${icon("plus", 17)} 创建项目并获取结构`}</button></div>
      </form>
    </div>`;
  }

  function renderNewUserModal() {
    const f = state.ui.newUser;
    return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="newUserTitle">
      ${modalHeader("新建内部账号", "账号由管理员创建，不开放公开注册", "newUserTitle")}
      <form id="createUserForm">
        <div class="modal-body">
          ${state.ui.modalError ? `<div class="info-banner is-danger" role="alert" style="margin-bottom:14px">${icon("alert", 18)}<span>${escapeHtml(state.ui.modalError)}</span></div>` : ""}
          <div class="field"><label for="newUsername">用户名 *</label><input id="newUsername" type="text" value="${escapeHtml(f.username)}" maxlength="32" placeholder="字母、数字、点、短横线或下划线" data-ui="newUser.username" autocomplete="off" /></div>
          <div class="field"><label for="newDisplayName">显示名称 *</label><input id="newDisplayName" type="text" value="${escapeHtml(f.displayName)}" maxlength="80" placeholder="例如：张明" data-ui="newUser.displayName" /></div>
          <div class="field"><label for="newEmail">邮箱</label><input id="newEmail" type="text" value="${escapeHtml(f.email)}" maxlength="120" placeholder="可选" data-ui="newUser.email" /></div>
          <div class="field"><label for="newRole">角色</label><select id="newRole" data-ui="newUser.role"><option value="researcher" ${f.role === "researcher" ? "selected" : ""}>研究人员</option><option value="expert_admin" ${f.role === "expert_admin" ? "selected" : ""}>专家/管理员</option></select></div>
          <div class="field"><label for="newPassword">初始密码 *</label><input id="newPassword" type="password" value="${escapeHtml(f.password)}" autocomplete="new-password" placeholder="至少 10 位，包含字母和数字" data-ui="newUser.password" /><p class="password-strength">请通过安全渠道告知成员，并提醒首次登录后修改。</p></div>
        </div>
        <div class="modal-footer"><button class="btn btn-secondary" type="button" data-action="close-modal" ${state.ui.modalBusy ? "disabled" : ""}>取消</button><button class="btn btn-primary" type="submit" ${state.ui.modalBusy ? "disabled" : ""}>${state.ui.modalBusy ? '<span class="spinner"></span> 正在创建' : `${icon("plus", 17)} 创建账号`}</button></div>
      </form>
    </div>`;
  }

  function renderChangePasswordModal() {
    const f = state.ui.passwordForm;
    return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="changePasswordTitle">
      ${modalHeader("修改登录密码", "修改后其他设备上的旧会话会立即失效", "changePasswordTitle")}
      <form id="changePasswordForm">
        <div class="modal-body">
          ${state.ui.modalError ? `<div class="info-banner is-danger" role="alert" style="margin-bottom:14px">${icon("alert", 18)}<span>${escapeHtml(state.ui.modalError)}</span></div>` : ""}
          <div class="field"><label for="currentPassword">当前密码 *</label><input id="currentPassword" type="password" value="${escapeHtml(f.currentPassword)}" autocomplete="current-password" data-ui="passwordForm.currentPassword" /></div>
          <div class="field"><label for="nextPassword">新密码 *</label><input id="nextPassword" type="password" value="${escapeHtml(f.newPassword)}" autocomplete="new-password" placeholder="至少 10 位，包含字母和数字" data-ui="passwordForm.newPassword" /></div>
          <div class="field"><label for="confirmPassword">确认新密码 *</label><input id="confirmPassword" type="password" value="${escapeHtml(f.confirmPassword)}" autocomplete="new-password" data-ui="passwordForm.confirmPassword" /></div>
        </div>
        <div class="modal-footer"><button class="btn btn-secondary" type="button" data-action="close-modal" ${state.ui.modalBusy ? "disabled" : ""}>取消</button><button class="btn btn-primary" type="submit" ${state.ui.modalBusy ? "disabled" : ""}>${state.ui.modalBusy ? '<span class="spinner"></span> 正在修改' : `${icon("key", 17)} 修改密码`}</button></div>
      </form>
    </div>`;
  }

  function renderConfirmDeleteFileModal() {
    const file = state.ui.modalData?.file;
    if (!file) return "";
    return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="deleteFileTitle">
      ${modalHeader("删除项目文件", "此操作会同时移除数据库记录与服务器本地文件", "deleteFileTitle")}
      <div class="modal-body"><p class="confirm-copy">确定删除 <strong>${escapeHtml(file.originalName)}</strong> 吗？文件大小 ${formatBytes(file.size)}，上传人为 ${escapeHtml(file.uploadedBy.displayName)}。删除后项目报告将不再包含该文件。</p>${state.ui.modalError ? `<div class="info-banner is-danger" role="alert" style="margin-top:14px">${icon("alert", 18)}<span>${escapeHtml(state.ui.modalError)}</span></div>` : ""}</div>
      <div class="modal-footer"><button class="btn btn-secondary" type="button" data-action="close-modal" ${state.ui.modalBusy ? "disabled" : ""}>保留文件</button><button class="btn btn-danger" type="button" data-action="confirm-delete-file" data-id="${escapeHtml(file.id)}" ${state.ui.modalBusy ? "disabled" : ""}>${state.ui.modalBusy ? '<span class="spinner"></span> 正在删除' : `${icon("trash", 17)} 确认删除`}</button></div>
    </div>`;
  }

  function renderUploadScreeningExportModal() {
    const job = (state.currentJobs || []).find(
      (item) => item.id === state.ui.modalData?.jobId,
    );
    if (!job) return "";
    return `<div class="modal is-wide" role="dialog" aria-modal="true" aria-labelledby="exportUploadTitle">
      ${modalHeader("回传 DrugCLIP 结果导出", `${job.jobName} · 外部任务 ID ${job.externalJobId}`, "exportUploadTitle")}
      <form id="exportUploadForm">
        <div class="modal-body">
          ${state.ui.modalError ? `<div class="info-banner is-danger" role="alert" style="margin-bottom:14px">${icon("alert", 18)}<span>${escapeHtml(state.ui.modalError)}</span></div>` : ""}
          <div class="info-banner" style="margin-bottom:15px">${icon("shield", 18)}<span><strong>只上传你有权使用的真实导出文件</strong>系统不会调用 DrugCLIP 私有接口。原始文件会永久归档并计算 SHA-256；解析器识别 SMILES 与 DrugCLIP score，支持 CSV、TSV、JSON、XLSX 或包含这些文件的 ZIP。</span></div>
          <div class="field"><label for="exportFileInput">DrugCLIP 结果文件 *</label><div class="file-input-wrap export-file-wrap"><span id="exportFileLabel">${escapeHtml(state.ui.exportFileName || "点击选择结果文件（最大 50 MB）")}</span><input id="exportFileInput" type="file" accept=".csv,.tsv,.txt,.json,.xlsx,.zip" data-change="export-file-input" ${state.ui.modalBusy ? "disabled" : ""} /></div><p class="field-hint">推荐导出包含外部化合物编号、library_name、smiles、similarity（DrugCLIP score）与 vina_docking_score 的表格；缺失编号时系统会按行号生成内部编号并给出提示。</p></div>
          <div class="screening-export-metadata"><div><span>任务 ID</span><strong>${escapeHtml(job.externalJobId)}</strong></div><div><span>分子库</span><strong>${escapeHtml(job.moleculeLibrary)}</strong></div><div><span>筛选模型</span><strong>${escapeHtml(job.screeningModel)}</strong></div><div><span>Top-K</span><strong>${job.topK ?? "—"}</strong></div></div>
          ${state.ui.modalBusy ? `<div class="loading-block" role="status" style="margin-top:16px"><span class="loading-spinner"></span><span><strong>正在校验并解析导出文件</strong><small>检查 SHA-256、字段列、SMILES、DrugCLIP 分数并写入候选结果，请勿关闭窗口。</small></span></div>` : ""}
        </div>
        <div class="modal-footer"><button class="btn btn-secondary" type="button" data-action="close-modal" ${state.ui.modalBusy ? "disabled" : ""}>取消</button><button class="btn btn-primary" type="submit" ${state.ui.exportFileName && !state.ui.modalBusy ? "" : "disabled"}>${state.ui.modalBusy ? '<span class="spinner"></span> 正在解析' : `${icon("upload", 17)} 上传并校验结果`}</button></div>
      </form>
    </div>`;
  }

  function renderUploadPocketOutputModal() {
    const job = (state.currentPocketJobs || []).find(
      (item) => item.id === state.ui.modalData?.jobId,
    );
    if (!job) return "";
    const toolLabel = job.tool === "p2rank" ? "P2Rank" : "fpocket";
    return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="pocketUploadTitle">
      ${modalHeader(`上传 ${toolLabel} 输出`, `半自动口袋预测 · ${job.createdBy.displayName} · ${formatDateTime(job.createdAt)}`, "pocketUploadTitle")}
      <form id="pocketOutputForm">
        <div class="modal-body">
          ${state.ui.modalError ? `<div class="info-banner is-danger" role="alert" style="margin-bottom:14px">${icon("alert", 18)}<span>${escapeHtml(state.ui.modalError)}</span></div>` : ""}
          <div class="info-banner" style="margin-bottom:15px">${icon("info", 18)}<span><strong>${toolLabel} 输出要求</strong>${job.tool === "p2rank" ? "上传包含 *_predictions.csv 的输出压缩包或 CSV；推荐保留 rank、score、probability、center_x/y/z、residue_ids 列。" : "上传包含 *_info.txt 的 fpocket 输出压缩包或文本文件；系统解析 Pocket、Score、Druggability Score、Real volume 与中心坐标。"}</span></div>
          <div class="field"><label for="pocketOutputFile">${toolLabel} 输出文件 *</label><div class="file-input-wrap"><span id="pocketOutputLabel">${escapeHtml(state.ui.pocketUploadName || "选择 ZIP、TAR.GZ、CSV 或 TXT 输出")}</span><input id="pocketOutputFile" type="file" accept=".zip,.tar.gz,.tgz,.tar,.csv,.tsv,.txt" data-change="pocket-output-input" ${state.ui.modalBusy ? "disabled" : ""} /></div></div>
          ${state.ui.modalBusy ? `<div class="loading-block" role="status" style="margin-top:16px"><span class="loading-spinner"></span><span><strong>正在校验并解析 ${toolLabel} 输出</strong><small>识别工具输出文件、提取口袋排名与指标，并保存原始归档 SHA-256。</small></span></div>` : ""}
        </div>
        <div class="modal-footer"><button class="btn btn-secondary" type="button" data-action="close-modal" ${state.ui.modalBusy ? "disabled" : ""}>取消</button><button class="btn btn-primary" type="submit" ${state.ui.pocketUploadFile && !state.ui.modalBusy ? "" : "disabled"}>${state.ui.modalBusy ? '<span class="spinner"></span> 正在解析' : `${icon("upload", 17)} 上传并解析口袋`}</button></div>
      </form>
    </div>`;
  }

  function renderUploadGromacsResultModal() {
    const job = (state.currentGromacsJobs || []).find(
      (item) => item.id === state.ui.modalData?.jobId,
    );
    if (!job) return "";
    return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="gromacsUploadTitle">
      ${modalHeader("回传 GROMACS 结果归档", `${job.jobName} · ${job.templateVersion}`, "gromacsUploadTitle")}
      <form id="gromacsResultForm">
        <div class="modal-body">
          ${state.ui.modalError ? `<div class="info-banner is-danger" role="alert" style="margin-bottom:14px">${icon("alert", 18)}<span>${escapeHtml(state.ui.modalError)}</span></div>` : ""}
          <div class="info-banner" style="margin-bottom:15px">${icon("info", 18)}<span><strong>支持标准 GROMACS 结果归档</strong>上传 ZIP、TAR.GZ 或 TAR，至少包含真实 <code>.log</code> 或 <code>.xvg</code>。首次验证无需上传很大的 <code>.xtc/.trr</code> 轨迹。系统不运行 GROMACS，只校验和解析你在 Linux 计算器产生的真实输出。</span></div>
          <div class="field"><label for="gromacsResultFile">GROMACS 结果归档 *</label><div class="file-input-wrap"><span id="gromacsResultLabel">${escapeHtml(state.ui.gromacsResultName || "选择 ZIP / TAR.GZ / TAR 结果归档")}</span><input id="gromacsResultFile" type="file" accept=".zip,.tar.gz,.tgz,.tar" data-change="gromacs-result-input" ${state.ui.modalBusy ? "disabled" : ""} /></div></div>
          ${state.ui.modalBusy ? `<div class="loading-block" role="status" style="margin-top:16px"><span class="loading-spinner"></span><span><strong>正在校验并解析 GROMACS 归档</strong><small>查找 .log/.xvg，识别版本、阶段和曲线数据，并保存原始归档 SHA-256。</small></span></div>` : ""}
        </div>
        <div class="modal-footer"><button class="btn btn-secondary" type="button" data-action="close-modal" ${state.ui.modalBusy ? "disabled" : ""}>取消</button><button class="btn btn-primary" type="submit" ${state.ui.gromacsResultFile && !state.ui.modalBusy ? "" : "disabled"}>${state.ui.modalBusy ? '<span class="spinner"></span> 正在解析' : `${icon("upload", 17)} 上传并解析 GROMACS`}</button></div>
      </form>
    </div>`;
  }

  function renderUploadAdmetResultModal() {
    const job = (state.currentAdmetJobs || []).find((item) => item.id === state.ui.modalData?.jobId);
    if (!job) return "";
    return `<div class="modal is-wide" role="dialog" aria-modal="true" aria-labelledby="admetUploadTitle">${modalHeader("上传 ADMETlab 结果", `${job.jobName} · 已选候选 ${job.parsed?.candidateCount || "—"} 个`, "admetUploadTitle")}<form id="admetResultForm"><div class="modal-body">${state.ui.modalError ? `<div class="info-banner is-danger" role="alert" style="margin-bottom:14px">${icon("alert", 18)}<span>${escapeHtml(state.ui.modalError)}</span></div>` : ""}<div class="info-banner" style="margin-bottom:15px">${icon("info", 18)}<span><strong>上传真实 ADMETlab 导出表</strong>支持 CSV、TSV、XLSX、JSON 或 ZIP。系统会识别 SMILES / 化合物编号，把其余端点列动态保存；未能匹配到已选候选的行会保留并标记。</span></div><div class="field"><label for="admetResultFile">ADMETlab 结果文件 *</label><div class="file-input-wrap"><span id="admetResultLabel">${escapeHtml(state.ui.admetUploadName || "选择 CSV / TSV / XLSX / JSON / ZIP")}</span><input id="admetResultFile" type="file" accept=".csv,.tsv,.txt,.json,.xlsx,.zip" data-change="admet-result-input" ${state.ui.modalBusy ? "disabled" : ""} /></div></div>${state.ui.modalBusy ? `<div class="loading-block" role="status" style="margin-top:16px"><span class="loading-spinner"></span><span><strong>正在校验并合并 ADMETlab 结果</strong><small>识别化合物列、保存全部端点并匹配已选候选。</small></span></div>` : ""}</div><div class="modal-footer"><button class="btn btn-secondary" type="button" data-action="close-modal" ${state.ui.modalBusy ? "disabled" : ""}>取消</button><button class="btn btn-primary" type="submit" ${state.ui.admetUploadFile && !state.ui.modalBusy ? "" : "disabled"}>${state.ui.modalBusy ? '<span class="spinner"></span> 正在解析' : `${icon("upload", 17)} 上传并合并`}</button></div></form></div>`;
  }

  function renderUploadHdockFileModal() {
    const data = state.ui.modalData || {};
    const job = (state.currentHdockJobs || []).find((item) => item.id === data.jobId);
    if (!job) return "";
    const isResult = data.kind === "result";
    const slot = data.slot === "b" ? "b" : "a";
    const title = isResult ? "上传 HDOCK 结果归档" : `上传 HDOCK 组分 ${slot.toUpperCase()}`;
    const desc = isResult
      ? "归档需包含 model 与 score 的评分表（CSV/TSV/TXT/OUT），可同时包含 PDB/CIF 模型"
      : slot === "a"
        ? job.componentAName
        : job.componentBName;
    return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="hdockUploadTitle">${modalHeader(title, desc, "hdockUploadTitle")}<form id="hdockUploadForm"><div class="modal-body">${state.ui.modalError ? `<div class="info-banner is-danger" role="alert" style="margin-bottom:14px">${icon("alert", 18)}<span>${escapeHtml(state.ui.modalError)}</span></div>` : ""}<div class="field"><label for="hdockFileInput">${isResult ? "HDOCK 结果归档 *" : "大分子结构文件 *"}</label><div class="file-input-wrap"><span id="hdockFileLabel">${escapeHtml(state.ui.hdockFileName || (isResult ? "选择 ZIP / TAR.GZ / TAR" : "选择 PDB / CIF 或包含结构的归档"))}</span><input id="hdockFileInput" type="file" accept="${isResult ? ".zip,.tar.gz,.tgz,.tar" : ".pdb,.cif,.ent,.zip,.tar.gz,.tgz,.tar"}" data-change="hdock-file-input" ${state.ui.modalBusy ? "disabled" : ""} /></div></div>${state.ui.modalBusy ? `<div class="loading-block" role="status" style="margin-top:16px"><span class="loading-spinner"></span><span><strong>正在处理 HDOCK 文件</strong><small>保存原始文件并计算 SHA-256；结果文件还需识别模型评分表。</small></span></div>` : ""}</div><div class="modal-footer"><button class="btn btn-secondary" type="button" data-action="close-modal" ${state.ui.modalBusy ? "disabled" : ""}>取消</button><button class="btn btn-primary" type="submit" ${state.ui.hdockFile && !state.ui.modalBusy ? "" : "disabled"}>${state.ui.modalBusy ? '<span class="spinner"></span> 处理中' : `${icon("upload", 17)} ${isResult ? "上传并解析结果" : "上传组分文件"}`}</button></div></form></div>`;
  }

  function renderUploadHaddockResultModal() {
    const job = (state.currentHaddockJobs || []).find((item) => item.id === state.ui.modalData?.jobId);
    if (!job) return "";
    return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="haddockUploadTitle">${modalHeader("上传 HADDOCK 结果归档", `${job.jobName} · HADDOCK ${job.haddockVersion}`, "haddockUploadTitle")}<form id="haddockResultForm"><div class="modal-body">${state.ui.modalError ? `<div class="info-banner is-danger" role="alert" style="margin-bottom:14px">${icon("alert", 18)}<span>${escapeHtml(state.ui.modalError)}</span></div>` : ""}<div class="info-banner" style="margin-bottom:15px">${icon("info", 18)}<span><strong>上传真实 HADDOCK 结果包</strong>支持 ZIP、TAR.GZ 或 TAR。系统识别包含 model / score / cluster 的评分表，或从模型文件与文本中读取 HADDOCK score；无评分信息时明确拒绝。</span></div><div class="field"><label for="haddockResultFileInput">HADDOCK 结果归档 *</label><div class="file-input-wrap"><span id="haddockResultLabel">${escapeHtml(state.ui.haddockResultName || "选择 ZIP / TAR.GZ / TAR")}</span><input id="haddockResultFileInput" type="file" accept=".zip,.tar.gz,.tgz,.tar" data-change="haddock-result-input" ${state.ui.modalBusy ? "disabled" : ""} /></div></div>${state.ui.modalBusy ? `<div class="loading-block" role="status" style="margin-top:16px"><span class="loading-spinner"></span><span><strong>正在校验并解析 HADDOCK 归档</strong><small>识别模型、评分、簇并保存原始文件 SHA-256。</small></span></div>` : ""}</div><div class="modal-footer"><button class="btn btn-secondary" type="button" data-action="close-modal" ${state.ui.modalBusy ? "disabled" : ""}>取消</button><button class="btn btn-primary" type="submit" ${state.ui.haddockResultFile && !state.ui.modalBusy ? "" : "disabled"}>${state.ui.modalBusy ? '<span class="spinner"></span> 正在解析' : `${icon("upload", 17)} 上传并解析 HADDOCK`}</button></div></form></div>`;
  }

  function modalHeader(title, description, id = "modalTitle") {
    return `<div class="modal-header"><div><h2 id="${escapeHtml(id)}">${escapeHtml(title)}</h2>${description ? `<p>${escapeHtml(description)}</p>` : ""}</div><button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="关闭弹窗">${icon("x", 20)}</button></div>`;
  }

  function upsertProject(project) {
    if (!project) return;
    const index = state.projects.findIndex((item) => item.id === project.id);
    if (index >= 0) state.projects[index] = { ...state.projects[index], ...project };
    if (state.currentProject?.id === project.id) {
      state.currentProject = { ...state.currentProject, ...project };
    } else if (!state.currentProject && state.route.name === "project") {
      state.currentProject = project;
    }
  }

  async function ensureBaseData(token) {
    if (state.integrations.length && state.projects.length) return true;
    const data = await api("/projects");
    if (token && token !== state.routeToken) return false;
    state.projects = data.projects;
    state.integrations = data.integrations;
    state.user = state.user || data.viewer;
    return true;
  }

  async function handleRoute() {
    if (!state.user) {
      renderAuth();
      return;
    }
    const token = ++state.routeToken;
    const route = parseRoute();
    state.route = route;
    closePopovers();
    state.ui.sidebarOpen = false;
    state.ui.structuresError = "";
    state.ui.structuresLoading = false;
    const active = route.name === "project" ? `project:${route.page}` : route.name;
    mountShell(renderLoading("正在读取真实后端数据", "请稍候，正在从 SQLite 与已配置的公开数据源加载。"), active);
    try {
      if (route.name === "overview") {
        const data = await api("/projects");
        if (token !== state.routeToken) return;
        state.projects = data.projects;
        state.integrations = data.integrations;
        state.user = data.viewer || state.user;
        const existing = state.currentProject
          ? data.projects.find((item) => item.id === state.currentProject.id)
          : null;
        state.currentProject = existing || data.projects[0] || null;
        document.title = "项目总览 · 筛研内部版";
        mountShell(renderOverview(), "overview");
        window.scrollTo(0, 0);
        return;
      }

      if (route.name === "boundaries") {
        const data = await api("/integrations/status");
        if (token !== state.routeToken) return;
        state.integrations = data.integrations;
        await ensureBaseData(token);
        if (token !== state.routeToken) return;
        document.title = "数据源与边界 · 筛研内部版";
        mountShell(renderBoundariesPage(), "boundaries");
        window.scrollTo(0, 0);
        return;
      }

      if (route.name === "users") {
        await ensureBaseData(token);
        if (token !== state.routeToken) return;
        if (state.publicMode) {
          document.title = "公开模式 · 筛研";
          mountShell(renderUsersPage(), "");
          window.scrollTo(0, 0);
          return;
        }
        if (state.user.role === "expert_admin") {
          const data = await api("/users");
          if (token !== state.routeToken) return;
          state.users = data.users;
        }
        document.title = "用户管理 · 筛研内部版";
        mountShell(renderUsersPage(), "users");
        window.scrollTo(0, 0);
        return;
      }

      if (route.name === "project") {
        const ready = await ensureBaseData(token);
        if (!ready || token !== state.routeToken) return;
        const bundle = await api(`/projects/${encodeURIComponent(route.projectId)}`);
        if (token !== state.routeToken) return;
        state.currentProject = bundle.project;
        upsertProject(bundle.project);
        state.currentFiles = bundle.files;
        state.currentAudit = bundle.audit;
        state.currentJobs = bundle.screeningJobs || [];
        state.currentPocketJobs = bundle.pocketJobs || [];
        state.currentGromacsJobs = bundle.gromacsJobs || [];
        state.currentAdmetJobs = bundle.admetJobs || [];
        state.currentHdockJobs = bundle.hdockJobs || [];
        state.currentHaddockJobs = bundle.haddockJobs || [];
        state.currentHits = bundle.hits || [];
        state.haddockRanking = bundle.haddockRanking || [];
        if (route.page === "screening") state.screeningCandidates = null;
        if (route.page === "admet") state.admetResults = null;
        if (route.page === "hits") {
          state.hitSelection = state.currentHits.map((hit) => hit.candidateId);
        }
        if (route.page === "pocket") {
          state.pocketPredictions = null;
          state.pocketPredictionsJob = null;
        }

        if (route.page === "structure" || route.page === "pocket") {
          const structureData = await api(
            `/projects/${encodeURIComponent(route.projectId)}/structures`,
          );
          if (token !== state.routeToken) return;
          state.currentProject = structureData.project;
          upsertProject(structureData.project);
          state.currentFiles = (await api(`/projects/${encodeURIComponent(route.projectId)}`)).files;
          state.structures = structureData.structures;
          state.structureSource = {
            ...structureData.source,
            fetchedAt: structureData.fetchedAt,
          };
          state.structuresProjectId = route.projectId;
          state.ui.selectedStructureId =
            state.currentProject.structure.id ||
            state.structures[0]?.id ||
            null;
        }

        if (route.page === "report") {
          const report = await api(`/projects/${encodeURIComponent(route.projectId)}/report`);
          if (token !== state.routeToken) return;
          state.report = report;
          state.currentProject = report.project;
          upsertProject(report.project);
          state.currentFiles = report.files;
          state.currentAudit = report.audit;
          state.currentJobs = report.screeningJobs || [];
          state.currentPocketJobs = report.pocketPredictionJobs || [];
          state.currentGromacsJobs = report.gromacsJobs || [];
          state.currentAdmetJobs = report.admetJobs || [];
          state.currentHdockJobs = report.hdockJobs || [];
          state.currentHaddockJobs = report.haddockJobs || [];
          state.currentHits = report.hits || [];
          state.haddockRanking = report.haddockRanking || [];
          state.structures = report.structures;
          state.structuresProjectId = route.projectId;
        }

        if (route.page === "haddock") {
          const candidateData = await api(
            `/projects/${encodeURIComponent(route.projectId)}/candidates`,
          );
          if (token !== state.routeToken) return;
          state.projectCandidates = candidateData.candidates || [];
          const currentJobs = state.currentHaddockJobs || [];
          state.activeHaddockJobId =
            currentJobs.find((job) => job.status === "validated")?.id ||
            currentJobs[0]?.id ||
            null;
        }
        if (route.page === "gromacs") {
          const currentJobs = state.currentGromacsJobs || [];
          state.activeGromacsJobId =
            currentJobs.find((job) => job.status === "validated")?.id ||
            currentJobs[0]?.id ||
            null;
        }
        if (route.page === "hits") {
          if (token !== state.routeToken) return;
          state.hitSelection = state.currentHits.map((hit) => hit.candidateId);
        }
        if (route.page === "admet") {
          const currentJobs = state.currentAdmetJobs || [];
          state.activeAdmetJobId =
            currentJobs.find((job) => job.status === "validated")?.id ||
            currentJobs[0]?.id ||
            null;
        }
        if (route.page === "hdock") {
          const currentJobs = state.currentHdockJobs || [];
          state.activeHdockJobId =
            currentJobs.find((job) => job.status === "validated")?.id ||
            currentJobs[0]?.id ||
            null;
        }

        const pageTitle = {
          home: "项目首页",
          structure: "靶点与结构",
          pocket: "口袋记录",
          screening: "DrugCLIP 初筛",
          admet: "ADMET 预测",
          haddock: "HADDOCK 小分子",
          hits: "苗头化合物",
          hdock: "HDOCK 大分子",
          gromacs: "GROMACS 模拟",
          files: "项目文件",
          report: "研究报告",
        }[route.page];
        document.title = `${pageTitle} · ${state.currentProject.name} · 筛研内部版`;
        const content =
          route.page === "structure"
            ? renderStructurePage(state.currentProject)
            : route.page === "pocket"
              ? renderPocketPage(state.currentProject)
              : route.page === "screening"
                ? renderScreeningPage(state.currentProject)
              : route.page === "admet"
                ? renderAdmetPage(state.currentProject)
              : route.page === "haddock"
                ? renderHaddockPage(state.currentProject)
              : route.page === "hits"
                ? renderHitsPage(state.currentProject)
              : route.page === "hdock"
                ? renderHdockPage(state.currentProject)
              : route.page === "gromacs"
                ? renderGromacsPage(state.currentProject)
              : route.page === "files"
                ? renderFilesPage(state.currentProject)
                : route.page === "report"
                  ? renderReportPage(state.report)
                  : renderProjectHome(state.currentProject, state.currentAudit);
        mountShell(content, `project:${route.page}`);
        window.scrollTo(0, 0);
        return;
      }

      navigate("#/overview");
    } catch (error) {
      if (token !== state.routeToken) return;
      if (error instanceof ApiClientError && error.status === 401) return;
      mountShell(renderRouteError(error), active);
    }
  }

  async function reloadCurrentProjectBundle(projectId) {
    const bundle = await api(`/projects/${encodeURIComponent(projectId)}`);
    state.currentProject = bundle.project;
    upsertProject(bundle.project);
    state.currentFiles = bundle.files;
    state.currentAudit = bundle.audit;
    state.currentJobs = bundle.screeningJobs || [];
    state.currentPocketJobs = bundle.pocketJobs || [];
    state.currentGromacsJobs = bundle.gromacsJobs || [];
    state.currentAdmetJobs = bundle.admetJobs || [];
    state.currentHdockJobs = bundle.hdockJobs || [];
    state.currentHaddockJobs = bundle.haddockJobs || [];
    state.currentHits = bundle.hits || [];
    state.haddockRanking = bundle.haddockRanking || [];
  }

  async function reloadProjects() {
    const data = await api("/projects");
    state.projects = data.projects;
    state.integrations = data.integrations;
    if (state.currentProject) {
      state.currentProject =
        data.projects.find((item) => item.id === state.currentProject.id) ||
        state.currentProject;
    }
  }

  async function refreshStructures(force = false) {
    const project = state.currentProject;
    if (!project) return;
    state.ui.structuresLoading = true;
    state.ui.structuresError = "";
    rerenderCurrent();
    try {
      const data = await api(
        `/projects/${encodeURIComponent(project.id)}/structures${force ? "?refresh=1" : ""}`,
      );
      state.currentProject = data.project;
      upsertProject(data.project);
      state.structures = data.structures;
      state.structureSource = { ...data.source, fetchedAt: data.fetchedAt };
      state.structuresProjectId = project.id;
      state.ui.selectedStructureId =
        data.project.structure.id || data.structures[0]?.id || null;
      if (force) toast("已刷新 UniProt、RCSB PDB 与 AlphaFold 真实快照。", "success");
    } catch (error) {
      state.ui.structuresError = error.message || "刷新失败";
    } finally {
      state.ui.structuresLoading = false;
      if (state.route.name === "project" && state.route.page === "structure") {
        state.lastContent = renderStructurePage(state.currentProject);
        rerenderCurrent();
        window.scrollTo(0, 0);
      }
    }
  }

  async function searchNewProjectTarget() {
    const form = state.ui.newProject;
    form.error = "";
    form.candidates = [];
    form.selectedIndex = -1;
    form.projectName = "";
    const query = String(form.query || "").trim();
    if (!query) {
      form.error = "请输入蛋白名称、基因、UniProt 或 PDB 编号";
      renderModal();
      return;
    }
    form.loading = true;
    renderModal();
    try {
      const data = await api(`/targets/search?q=${encodeURIComponent(query)}`);
      form.mode = data.mode;
      form.candidates = data.candidates;
      form.selectedIndex = 0;
      const first = data.candidates[0];
      form.projectName = `${first.gene || first.name} 筛选项目`;
    } catch (error) {
      form.error = error.message || "公开靶点查询失败";
    } finally {
      form.loading = false;
      if (state.ui.modal === "newProject") renderModal();
    }
  }

  async function createProjectFromModal() {
    const form = state.ui.newProject;
    const candidate = form.candidates[form.selectedIndex];
    if (!candidate) return;
    state.ui.modalBusy = true;
    state.ui.modalError = "";
    renderModal();
    try {
      const data = await api("/projects", {
        method: "POST",
        json: { name: form.projectName.trim(), targetAccession: candidate.accession },
      });
      closeModal();
      await reloadProjects();
      state.currentProject = data.project;
      upsertProject(data.project);
      toast("项目已创建，正在从公开源获取真实结构候选。", "success");
      navigate(routeHash(data.project.id, "structure"));
    } catch (error) {
      state.ui.modalBusy = false;
      state.ui.modalError = error.message || "创建项目失败";
      renderModal();
    }
  }

  async function saveManualPocket() {
    const label = document.getElementById("pocketLabel")?.value.trim() || "";
    const residues = document.getElementById("pocketResidues")?.value.trim() || "";
    const note = document.getElementById("pocketNote")?.value.trim() || "";
    if (!label || !residues) {
      toast("请填写口袋名称与关键残基。", "error");
      return;
    }
    const project = state.currentProject;
    const button = document.querySelector('#pocketForm button[type="submit"]');
    if (button) {
      button.disabled = true;
      button.innerHTML = `<span class="spinner"></span> 正在保存`;
    }
    try {
      const data = await api(`/projects/${encodeURIComponent(project.id)}/pocket`, {
        method: "POST",
        json: { label, residues, note },
      });
      state.currentProject = data.project;
      upsertProject(data.project);
      await reloadCurrentProjectBundle(project.id);
      state.lastContent = renderPocketPage(state.currentProject);
      rerenderCurrent();
      toast("人工口袋记录已保存到数据库并写入审计。", "success");
    } catch (error) {
      toast(error.message || "保存失败", "error");
      rerenderCurrent();
    }
  }

  async function uploadSelectedFile() {
    const input = document.getElementById("fileInput");
    const category = document.getElementById("fileCategory")?.value || "other";
    const file = input?.files?.[0];
    const project = state.currentProject;
    if (!file) {
      toast("请先选择要上传的本地文件。", "error");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      toast("单个文件不能超过 50 MB。", "error");
      return;
    }
    const button = document.getElementById("uploadSubmit");
    if (button) {
      button.disabled = true;
      button.innerHTML = `<span class="spinner"></span> 正在上传`;
    }
    try {
      const data = await api(
        `/projects/${encodeURIComponent(project.id)}/files?category=${encodeURIComponent(category)}&filename=${encodeURIComponent(file.name)}`,
        {
          method: "POST",
          body: file,
          contentType: file.type || "application/octet-stream",
        },
      );
      state.ui.selectedFileName = "";
      await reloadCurrentProjectBundle(project.id);
      state.lastContent = renderFilesPage(state.currentProject);
      rerenderCurrent();
      toast(`文件“${data.file.originalName}”已上传并计算 SHA-256。`, "success");
    } catch (error) {
      toast(error.message || "文件上传失败", "error");
      rerenderCurrent();
    }
  }

  async function confirmDeleteFile(fileId) {
    state.ui.modalBusy = true;
    state.ui.modalError = "";
    renderModal();
    try {
      await api(`/files/${encodeURIComponent(fileId)}`, { method: "DELETE" });
      const projectId = state.currentProject.id;
      closeModal();
      await reloadCurrentProjectBundle(projectId);
      state.lastContent = renderFilesPage(state.currentProject);
      rerenderCurrent();
      toast("文件记录与本地内容已删除。", "success");
    } catch (error) {
      state.ui.modalBusy = false;
      state.ui.modalError = error.message || "删除失败";
      renderModal();
    }
  }

  async function createInternalUser() {
    const f = state.ui.newUser;
    state.ui.modalBusy = true;
    state.ui.modalError = "";
    renderModal();
    try {
      const data = await api("/users", {
        method: "POST",
        json: {
          username: f.username.trim(),
          displayName: f.displayName.trim(),
          email: f.email.trim(),
          role: f.role,
          password: f.password,
        },
      });
      closeModal();
      state.users = (await api("/users")).users;
      state.lastContent = renderUsersPage();
      rerenderCurrent();
      toast(`内部账号 @${data.user.username} 已创建。`, "success");
    } catch (error) {
      state.ui.modalBusy = false;
      state.ui.modalError = error.message || "创建账号失败";
      renderModal();
    }
  }

  async function updateUser(userId, payload, successMessage) {
    try {
      await api(`/users/${encodeURIComponent(userId)}`, { method: "PATCH", json: payload });
      state.users = (await api("/users")).users;
      state.lastContent = renderUsersPage();
      rerenderCurrent();
      toast(successMessage, "success");
    } catch (error) {
      toast(error.message || "更新账号失败", "error");
    }
  }

  async function changeOwnPassword() {
    const f = state.ui.passwordForm;
    if (!f.currentPassword || !f.newPassword) {
      state.ui.modalError = "请填写当前密码与新密码";
      renderModal();
      return;
    }
    if (f.newPassword !== f.confirmPassword) {
      state.ui.modalError = "两次输入的新密码不一致";
      renderModal();
      return;
    }
    state.ui.modalBusy = true;
    state.ui.modalError = "";
    renderModal();
    try {
      const data = await api("/auth/change-password", {
        method: "POST",
        json: {
          currentPassword: f.currentPassword,
          newPassword: f.newPassword,
        },
      });
      state.user = data.user;
      closeModal();
      rerenderCurrent();
      toast("密码已修改，其他设备上的旧会话已失效。", "success");
    } catch (error) {
      state.ui.modalBusy = false;
      state.ui.modalError = error.message || "修改密码失败";
      renderModal();
    }
  }

  async function prepareDrugclipMaterial() {
    const project = state.currentProject;
    const button = document.querySelector('[data-action="prepare-drugclip-material"]');
    if (button) {
      button.disabled = true;
      button.innerHTML = `<span class="spinner"></span> 正在准备`;
    }
    try {
      await api(`/projects/${encodeURIComponent(project.id)}/screening/drugclip/material`, {
        method: "POST",
        json: {},
      });
      await reloadCurrentProjectBundle(project.id);
      state.lastContent = renderScreeningPage(state.currentProject);
      rerenderCurrent();
      toast("真实结构文件与 DrugCLIP 提交清单已生成并写入项目文件。", "success");
    } catch (error) {
      toast(error.message || "准备 DrugCLIP 材料失败", "error");
      rerenderCurrent();
    }
  }

  async function saveScreeningJob() {
    const project = state.currentProject;
    const form = state.ui.screeningForm;
    if (!form.jobName.trim() || !form.externalJobId.trim() || !form.screeningModel.trim()) {
      toast("请填写任务名称、DrugCLIP 任务 ID 与筛选模型。", "error");
      return;
    }
    try {
      const data = await api(`/projects/${encodeURIComponent(project.id)}/screening/jobs`, {
        method: "POST",
        json: {
          jobName: form.jobName.trim(),
          externalJobId: form.externalJobId.trim(),
          moleculeLibrary: "Drug The Whole Genome",
          screeningModel: form.screeningModel.trim(),
          topK: form.topK === "" ? null : Number(form.topK),
          notes: form.notes.trim(),
          status: "submitted",
        },
      });
      state.currentJobs = data.jobs;
      state.ui.screeningForm = {
        jobName: "",
        externalJobId: "",
        screeningModel: "",
        topK: "1000",
        notes: "",
      };
      await reloadCurrentProjectBundle(project.id);
      state.lastContent = renderScreeningPage(state.currentProject);
      rerenderCurrent();
      toast("DrugCLIP 人工任务已记录，可上传官网导出结果。", "success");
    } catch (error) {
      toast(error.message || "保存 DrugCLIP 人工任务失败", "error");
    }
  }

  function openScreeningExportUpload(jobId) {
    state.ui.exportFileName = "";
    state.ui.exportFile = null;
    openModal("uploadScreeningExport", { jobId });
  }

  async function uploadScreeningExport() {
    const project = state.currentProject;
    const jobId = state.ui.modalData?.jobId;
    const file = state.ui.exportFile || document.getElementById("exportFileInput")?.files?.[0];
    if (!jobId) return;
    if (!file) {
      state.ui.modalError = "请选择 DrugCLIP 导出的结果文件";
      renderModal();
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      state.ui.modalError = "结果文件不能超过 50 MB";
      renderModal();
      return;
    }
    state.ui.modalBusy = true;
    state.ui.modalError = "";
    renderModal();
    try {
      const data = await api(
        `/projects/${encodeURIComponent(project.id)}/screening/jobs/${encodeURIComponent(jobId)}/export?filename=${encodeURIComponent(file.name)}`,
        {
          method: "POST",
          body: file,
          contentType: file.type || "application/octet-stream",
        },
      );
      state.ui.modalBusy = false;
      state.ui.exportFileName = "";
      state.ui.exportFile = null;
      closeModal();
      await reloadCurrentProjectBundle(project.id);
      state.screeningCandidates = {
        job: data.job,
        candidates: data.candidates,
        total: data.total,
        selectedTotal: data.selectedTotal,
        validation: data.validation,
      };
      state.lastContent = renderScreeningPage(state.currentProject);
      rerenderCurrent();
      toast(
        `结果文件校验通过：解析 ${data.validation.validRows} / ${data.validation.totalRows} 行有效候选。`,
        "success",
      );
      requestAnimationFrame(() => {
        document.querySelector(".candidate-results-panel")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    } catch (error) {
      state.ui.modalBusy = false;
      let message = error.message || "结果文件解析失败";
      if (error.details?.sampleErrors?.length) {
        const sample = error.details.sampleErrors
          .slice(0, 3)
          .map((item) => `第 ${item.row} 行：${item.message}`)
          .join("；");
        message += `（${sample}）`;
      } else if (error.details?.headers?.length) {
        message += `（检测到的表头：${error.details.headers.slice(0, 12).join("、")}）`;
      }
      state.ui.modalError = message;
      renderModal();
      // 后端会把拒绝状态写入任务，刷新侧栏任务列表。
      try {
        await reloadCurrentProjectBundle(project.id);
        state.lastContent = renderScreeningPage(state.currentProject);
      } catch {
        // 保留当前弹窗错误，等待用户重试。
      }
    }
  }

  async function viewScreeningCandidates(jobId) {
    const project = state.currentProject;
    try {
      const data = await api(
        `/projects/${encodeURIComponent(project.id)}/screening/jobs/${encodeURIComponent(jobId)}/candidates`,
      );
      state.screeningCandidates = data;
      state.lastContent = renderScreeningPage(state.currentProject);
      rerenderCurrent();
      requestAnimationFrame(() => {
        document.querySelector(".candidate-results-panel")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    } catch (error) {
      toast(error.message || "读取候选结果失败", "error");
    }
  }

  async function setScreeningCandidateSelection(candidateId, selected) {
    const project = state.currentProject;
    const activeJobId = state.screeningCandidates?.job?.id;
    try {
      const data = await api(
        `/projects/${encodeURIComponent(project.id)}/screening/candidates/${encodeURIComponent(candidateId)}/selection`,
        { method: "PATCH", json: { selected } },
      );
      state.currentProject = data.project;
      upsertProject(data.project);
      if (activeJobId) {
        const refreshed = await api(
          `/projects/${encodeURIComponent(project.id)}/screening/jobs/${encodeURIComponent(activeJobId)}/candidates`,
        );
        state.screeningCandidates = refreshed;
      }
      await reloadCurrentProjectBundle(project.id);
      state.lastContent = renderScreeningPage(state.currentProject);
      rerenderCurrent();
      toast(
        selected
          ? `${data.candidate.externalCompoundId} 已选入后续流程（${data.selectedTotal}/10）。`
          : `${data.candidate.externalCompoundId} 已取消选择。`,
        selected ? "success" : "info",
      );
    } catch (error) {
      toast(error.message || "更新候选选择失败", "error");
      state.lastContent = renderScreeningPage(state.currentProject);
      rerenderCurrent();
    }
  }

  async function preparePocketPrediction() {
    const project = state.currentProject;
    const button = document.querySelector('[data-action="prepare-pocket-prediction"]');
    if (button) {
      button.disabled = true;
      button.innerHTML = `<span class="spinner"></span> 准备中`;
    }
    try {
      await api(`/projects/${encodeURIComponent(project.id)}/pocket-prediction/jobs`, {
        method: "POST",
        json: { tool: state.ui.pocketTool, notes: "" },
      });
      await reloadCurrentProjectBundle(project.id);
      state.lastContent = renderPocketPage(state.currentProject);
      rerenderCurrent();
      toast(
        `${state.ui.pocketTool === "p2rank" ? "P2Rank" : "fpocket"} 输入任务已准备，可下载 PDB 并在外部运行。`,
        "success",
      );
    } catch (error) {
      toast(error.message || "准备口袋预测任务失败", "error");
      rerenderCurrent();
    }
  }

  function openPocketOutputUpload(jobId) {
    state.ui.pocketUploadFile = null;
    state.ui.pocketUploadName = "";
    openModal("uploadPocketOutput", { jobId });
  }

  async function uploadPocketOutput() {
    const project = state.currentProject;
    const jobId = state.ui.modalData?.jobId;
    const file =
      state.ui.pocketUploadFile ||
      document.getElementById("pocketOutputFile")?.files?.[0];
    if (!jobId) return;
    if (!file) {
      state.ui.modalError = "请选择口袋预测输出文件";
      renderModal();
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      state.ui.modalError = "输出归档不能超过 50 MB";
      renderModal();
      return;
    }
    state.ui.modalBusy = true;
    state.ui.modalError = "";
    renderModal();
    try {
      const data = await api(
        `/projects/${encodeURIComponent(project.id)}/pocket-prediction/jobs/${encodeURIComponent(jobId)}/upload?filename=${encodeURIComponent(file.name)}`,
        {
          method: "POST",
          body: file,
          contentType: file.type || "application/octet-stream",
        },
      );
      state.ui.modalBusy = false;
      state.ui.pocketUploadFile = null;
      state.ui.pocketUploadName = "";
      closeModal();
      await reloadCurrentProjectBundle(project.id);
      state.pocketPredictions = { job: data.job, predictions: data.predictions };
      state.pocketPredictionsJob = data.job.id;
      state.lastContent = renderPocketPage(state.currentProject);
      rerenderCurrent();
      toast(`口袋预测输出校验通过：解析到 ${data.predictions.length} 个真实口袋。`, "success");
      requestAnimationFrame(() => {
        document.querySelector(".pocket-prediction-results")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    } catch (error) {
      state.ui.modalBusy = false;
      let message = error.message || "口袋预测输出解析失败";
      if (error.details?.files?.length) {
        message += `（检测到的文件：${error.details.files.slice(0, 8).join("、")}）`;
      }
      state.ui.modalError = message;
      renderModal();
      try {
        await reloadCurrentProjectBundle(project.id);
        state.lastContent = renderPocketPage(state.currentProject);
      } catch {
        // 保持当前错误弹窗，便于用户修正输出后重试。
      }
    }
  }

  async function viewPocketPredictions(jobId) {
    const project = state.currentProject;
    try {
      const data = await api(
        `/projects/${encodeURIComponent(project.id)}/pocket-prediction/jobs/${encodeURIComponent(jobId)}/pockets`,
      );
      state.pocketPredictions = data;
      state.pocketPredictionsJob = jobId;
      state.lastContent = renderPocketPage(state.currentProject);
      rerenderCurrent();
      requestAnimationFrame(() => {
        document.querySelector(".pocket-prediction-results")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    } catch (error) {
      toast(error.message || "读取预测口袋失败", "error");
    }
  }

  async function confirmPredictedPocket(predictionId) {
    const project = state.currentProject;
    const activeJobId = state.pocketPredictions?.job?.id || state.pocketPredictionsJob;
    try {
      const data = await api(
        `/projects/${encodeURIComponent(project.id)}/pocket-prediction/pockets/${encodeURIComponent(predictionId)}/confirm`,
        { method: "POST", json: {} },
      );
      state.currentProject = data.project;
      upsertProject(data.project);
      await reloadCurrentProjectBundle(project.id);
      if (activeJobId) {
        const refreshed = await api(
          `/projects/${encodeURIComponent(project.id)}/pocket-prediction/jobs/${encodeURIComponent(activeJobId)}/pockets`,
        );
        state.pocketPredictions = refreshed;
      }
      state.lastContent = renderPocketPage(state.currentProject);
      rerenderCurrent();
      toast(`已确认 ${data.pocket.label}，来源写入 ${data.project.pocket.source}。`, "success");
    } catch (error) {
      toast(error.message || "确认预测口袋失败", "error");
    }
  }

  async function prepareGromacsPackage() {
    const project = state.currentProject;
    const form = state.ui.gromacsForm;
    if (!form.candidateId || !form.jobName.trim()) {
      toast("请选择候选并填写 GROMACS 任务名称。", "error");
      return;
    }
    const button = document.querySelector('#gromacsJobForm button[type="submit"]');
    if (button) {
      button.disabled = true;
      button.innerHTML = `<span class="spinner"></span> 正在生成`;
    }
    try {
      const data = await api(`/projects/${encodeURIComponent(project.id)}/gromacs/jobs`, {
        method: "POST",
        json: {
          candidateId: form.candidateId,
          jobName: form.jobName.trim(),
          notes: form.notes.trim(),
        },
      });
      state.ui.gromacsForm = {
        candidateId: form.candidateId,
        jobName: "",
        notes: "",
      };
      state.activeGromacsJobId = data.job.id;
      await reloadCurrentProjectBundle(project.id);
      state.currentGromacsJobs = data.jobs;
      state.lastContent = renderGromacsPage(state.currentProject);
      rerenderCurrent();
      toast("GROMACS 半自动输入包已生成；请下载到 Linux 计算器验证。", "success");
    } catch (error) {
      toast(error.message || "生成 GROMACS 输入包失败", "error");
      rerenderCurrent();
    }
  }

  function openGromacsResultUpload(jobId) {
    state.ui.gromacsResultFile = null;
    state.ui.gromacsResultName = "";
    openModal("uploadGromacsResult", { jobId });
  }

  async function uploadGromacsResult() {
    const project = state.currentProject;
    const jobId = state.ui.modalData?.jobId;
    const file =
      state.ui.gromacsResultFile ||
      document.getElementById("gromacsResultFile")?.files?.[0];
    if (!jobId) return;
    if (!file) {
      state.ui.modalError = "请选择 GROMACS 结果归档";
      renderModal();
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      state.ui.modalError = "结果归档不能超过 50 MB；首次验证无需上传大轨迹文件";
      renderModal();
      return;
    }
    state.ui.modalBusy = true;
    state.ui.modalError = "";
    renderModal();
    try {
      const data = await api(
        `/projects/${encodeURIComponent(project.id)}/gromacs/jobs/${encodeURIComponent(jobId)}/result?filename=${encodeURIComponent(file.name)}`,
        {
          method: "POST",
          body: file,
          contentType: file.type || "application/octet-stream",
        },
      );
      state.ui.modalBusy = false;
      state.ui.gromacsResultFile = null;
      state.ui.gromacsResultName = "";
      closeModal();
      await reloadCurrentProjectBundle(project.id);
      state.activeGromacsJobId = data.job.id;
      state.lastContent = renderGromacsPage(state.currentProject);
      rerenderCurrent();
      toast(
        `GROMACS 结果已校验：识别 ${data.job.summary.recognizedFiles.length} 个文件${data.job.toolVersion ? `，版本 ${data.job.toolVersion}` : ""}。`,
        "success",
      );
      requestAnimationFrame(() => {
        document.querySelector(".gromacs-result-panel")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    } catch (error) {
      state.ui.modalBusy = false;
      let message = error.message || "GROMACS 结果归档解析失败";
      if (error.details?.files?.length) {
        message += `（检测到的文件：${error.details.files.slice(0, 8).join("、")}）`;
      }
      state.ui.modalError = message;
      renderModal();
      try {
        await reloadCurrentProjectBundle(project.id);
        state.lastContent = renderGromacsPage(state.currentProject);
      } catch {
        // 保持当前错误弹窗。
      }
    }
  }

  async function prepareAdmetJob() {
    const project = state.currentProject;
    const form = state.ui.admetForm;
    if (!form.jobName.trim()) {
      toast("请填写 ADMETlab 任务名称。", "error");
      return;
    }
    try {
      const data = await api(`/projects/${encodeURIComponent(project.id)}/admet/jobs`, {
        method: "POST",
        json: { jobName: form.jobName.trim(), notes: form.notes.trim() },
      });
      state.ui.admetForm = { jobName: "", notes: "" };
      state.activeAdmetJobId = data.job.id;
      await reloadCurrentProjectBundle(project.id);
      state.currentAdmetJobs = data.jobs;
      state.lastContent = renderAdmetPage(state.currentProject);
      rerenderCurrent();
      toast("候选 SMILES CSV 已生成；请在 ADMETlab 3.0 官网运行后回传结果。", "success");
    } catch (error) {
      toast(error.message || "准备 ADMETlab 任务失败", "error");
    }
  }

  function openAdmetResultUpload(jobId) {
    state.ui.admetUploadFile = null;
    state.ui.admetUploadName = "";
    openModal("uploadAdmetResult", { jobId });
  }

  async function uploadAdmetResult() {
    const project = state.currentProject;
    const jobId = state.ui.modalData?.jobId;
    const file = state.ui.admetUploadFile || document.getElementById("admetResultFile")?.files?.[0];
    if (!jobId || !file) return;
    state.ui.modalBusy = true;
    state.ui.modalError = "";
    renderModal();
    try {
      const data = await api(
        `/projects/${encodeURIComponent(project.id)}/admet/jobs/${encodeURIComponent(jobId)}/result?filename=${encodeURIComponent(file.name)}`,
        { method: "POST", body: file, contentType: file.type || "application/octet-stream" },
      );
      state.ui.modalBusy = false;
      state.ui.admetUploadFile = null;
      state.ui.admetUploadName = "";
      closeModal();
      await reloadCurrentProjectBundle(project.id);
      state.activeAdmetJobId = jobId;
      state.admetResults = {
        job: data.job,
        results: data.results,
        metricHeaders: data.metricHeaders,
      };
      state.lastContent = renderAdmetPage(state.currentProject);
      rerenderCurrent();
      toast(`ADMETlab 结果已解析：${data.job.matchedCount} / ${data.job.rowCount} 行匹配已选候选。`, "success");
    } catch (error) {
      state.ui.modalBusy = false;
      let message = error.message || "ADMETlab 结果解析失败";
      if (error.details?.headers?.length) message += `（表头：${error.details.headers.slice(0, 12).join("、")}）`;
      state.ui.modalError = message;
      renderModal();
      try {
        await reloadCurrentProjectBundle(project.id);
        state.lastContent = renderAdmetPage(state.currentProject);
      } catch {}
    }
  }

  async function viewAdmetResults(jobId) {
    const project = state.currentProject;
    try {
      const data = await api(`/projects/${encodeURIComponent(project.id)}/admet/jobs/${encodeURIComponent(jobId)}/results`);
      state.activeAdmetJobId = jobId;
      state.admetResults = data;
      state.lastContent = renderAdmetPage(state.currentProject);
      rerenderCurrent();
      requestAnimationFrame(() => document.querySelector(".gromacs-result-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (error) {
      toast(error.message || "读取 ADMETlab 结果失败", "error");
    }
  }

  async function prepareHdockJob() {
    const project = state.currentProject;
    const f = state.ui.hdockForm;
    if (!f.jobName.trim() || !f.componentAName.trim() || !f.componentBName.trim()) {
      toast("请填写任务名称、组分 A 和组分 B。", "error");
      return;
    }
    try {
      const data = await api(`/projects/${encodeURIComponent(project.id)}/hdock/jobs`, {
        method: "POST",
        json: {
          jobName: f.jobName.trim(),
          dockingMode: f.dockingMode,
          componentAName: f.componentAName.trim(),
          componentBName: f.componentBName.trim(),
          externalJobId: f.externalJobId.trim(),
          notes: f.notes.trim(),
        },
      });
      state.ui.hdockForm = {
        jobName: "",
        dockingMode: f.dockingMode,
        componentAName: "",
        componentBName: "",
        externalJobId: "",
        notes: "",
      };
      state.activeHdockJobId = data.job.id;
      await reloadCurrentProjectBundle(project.id);
      state.currentHdockJobs = data.jobs;
      state.lastContent = renderHdockPage(state.currentProject);
      rerenderCurrent();
      toast("HDOCK 大分子记录已创建，可上传两个组分文件。", "success");
    } catch (error) {
      toast(error.message || "创建 HDOCK 任务失败", "error");
    }
  }

  function openHdockUpload(jobId, kind, slot = "") {
    state.ui.hdockFile = null;
    state.ui.hdockFileName = "";
    openModal("uploadHdockFile", { jobId, kind, slot });
  }

  async function uploadHdockFile() {
    const project = state.currentProject;
    const data = state.ui.modalData || {};
    const file = state.ui.hdockFile || document.getElementById("hdockFileInput")?.files?.[0];
    if (!data.jobId || !file) return;
    state.ui.modalBusy = true;
    state.ui.modalError = "";
    renderModal();
    try {
      let apiPath;
      if (data.kind === "result") {
        apiPath = `/projects/${encodeURIComponent(project.id)}/hdock/jobs/${encodeURIComponent(data.jobId)}/result?filename=${encodeURIComponent(file.name)}`;
      } else {
        apiPath = `/projects/${encodeURIComponent(project.id)}/hdock/jobs/${encodeURIComponent(data.jobId)}/input?slot=${encodeURIComponent(data.slot)}&filename=${encodeURIComponent(file.name)}`;
      }
      const result = await api(apiPath, {
        method: "POST",
        body: file,
        contentType: file.type || "application/octet-stream",
      });
      state.ui.modalBusy = false;
      state.ui.hdockFile = null;
      state.ui.hdockFileName = "";
      closeModal();
      await reloadCurrentProjectBundle(project.id);
      state.activeHdockJobId = data.jobId;
      state.lastContent = renderHdockPage(state.currentProject);
      rerenderCurrent();
      toast(
        data.kind === "result"
          ? `HDOCK 结果已解析：${result.job.modelCount} 个模型，最佳评分 ${result.job.topScore}。`
          : `HDOCK 组分 ${String(data.slot).toUpperCase()} 已保存。`,
        "success",
      );
    } catch (error) {
      state.ui.modalBusy = false;
      let message = error.message || "HDOCK 文件处理失败";
      if (error.details?.files?.length) message += `（文件：${error.details.files.slice(0, 8).join("、")}）`;
      state.ui.modalError = message;
      renderModal();
      try {
        await reloadCurrentProjectBundle(project.id);
        state.lastContent = renderHdockPage(state.currentProject);
      } catch {}
    }
  }

  function viewHdockResult(jobId) {
    state.activeHdockJobId = jobId;
    state.lastContent = renderHdockPage(state.currentProject);
    rerenderCurrent();
    requestAnimationFrame(() => document.querySelector(".gromacs-result-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function prepareHaddockJob() {
    const project = state.currentProject;
    const f = state.ui.haddockForm;
    if (!f.candidateId || !f.jobName.trim()) {
      toast("请选择候选并填写 HADDOCK 任务名称。", "error");
      return;
    }
    const button = document.querySelector('#haddockJobForm button[type="submit"]');
    if (button) {
      button.disabled = true;
      button.innerHTML = `<span class="spinner"></span> 正在生成`;
    }
    try {
      const data = await api(`/projects/${encodeURIComponent(project.id)}/haddock/jobs`, {
        method: "POST",
        json: {
          candidateId: f.candidateId,
          jobName: f.jobName.trim(),
          externalJobId: f.externalJobId.trim(),
          haddockVersion: f.haddockVersion,
          notes: f.notes.trim(),
        },
      });
      state.ui.haddockForm = {
        candidateId: f.candidateId,
        jobName: "",
        externalJobId: "",
        haddockVersion: f.haddockVersion,
        notes: "",
      };
      state.activeHaddockJobId = data.job.id;
      await reloadCurrentProjectBundle(project.id);
      state.currentHaddockJobs = data.jobs;
      state.lastContent = renderHaddockPage(state.currentProject);
      rerenderCurrent();
      toast("HADDOCK 半自动材料包已生成。", "success");
    } catch (error) {
      toast(error.message || "准备 HADDOCK 材料失败", "error");
      rerenderCurrent();
    }
  }

  function openHaddockResultUpload(jobId) {
    state.ui.haddockResultFile = null;
    state.ui.haddockResultName = "";
    openModal("uploadHaddockResult", { jobId });
  }

  async function uploadHaddockResult() {
    const project = state.currentProject;
    const jobId = state.ui.modalData?.jobId;
    const file = state.ui.haddockResultFile || document.getElementById("haddockResultFileInput")?.files?.[0];
    if (!jobId || !file) return;
    state.ui.modalBusy = true;
    state.ui.modalError = "";
    renderModal();
    try {
      const data = await api(
        `/projects/${encodeURIComponent(project.id)}/haddock/jobs/${encodeURIComponent(jobId)}/result?filename=${encodeURIComponent(file.name)}`,
        { method: "POST", body: file, contentType: file.type || "application/octet-stream" },
      );
      state.ui.modalBusy = false;
      state.ui.haddockResultFile = null;
      state.ui.haddockResultName = "";
      closeModal();
      await reloadCurrentProjectBundle(project.id);
      state.activeHaddockJobId = jobId;
      state.haddockModels = { job: data.job, models: data.models };
      state.lastContent = renderHaddockPage(state.currentProject);
      rerenderCurrent();
      toast(`HADDOCK 结果已解析：${data.models.length} 个模型，最佳 score ${data.job.bestScore}。`, "success");
    } catch (error) {
      state.ui.modalBusy = false;
      let message = error.message || "HADDOCK 结果解析失败";
      if (error.details?.files?.length) message += `（文件：${error.details.files.slice(0, 8).join("、")}）`;
      state.ui.modalError = message;
      renderModal();
      try {
        await reloadCurrentProjectBundle(project.id);
        state.lastContent = renderHaddockPage(state.currentProject);
      } catch {}
    }
  }

  async function viewHaddockModels(jobId) {
    const project = state.currentProject;
    try {
      const data = await api(`/projects/${encodeURIComponent(project.id)}/haddock/jobs/${encodeURIComponent(jobId)}/models`);
      state.activeHaddockJobId = jobId;
      state.haddockModels = data;
      state.lastContent = renderHaddockPage(state.currentProject);
      rerenderCurrent();
      requestAnimationFrame(() => document.querySelector(".gromacs-result-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (error) {
      toast(error.message || "读取 HADDOCK 模型失败", "error");
    }
  }

  async function confirmHits() {
    const project = state.currentProject;
    const candidateIds = [...new Set(state.hitSelection || [])];
    if (candidateIds.length < 1 || candidateIds.length > 3) {
      toast("请选择 1–3 个苗头化合物。", "error");
      return;
    }
    try {
      const data = await api(`/projects/${encodeURIComponent(project.id)}/hits/confirm`, {
        method: "POST",
        json: { candidateIds },
      });
      state.currentProject = data.project;
      upsertProject(data.project);
      state.currentHits = data.hits;
      state.haddockRanking = data.ranking;
      state.hitSelection = data.hits.map((hit) => hit.candidateId);
      await reloadCurrentProjectBundle(project.id);
      state.lastContent = renderHitsPage(state.currentProject);
      rerenderCurrent();
      toast(`已确认 ${data.hits.length} 个苗头化合物；下一步可进入 GROMACS。`, "success");
    } catch (error) {
      toast(error.message || "确认苗头失败", "error");
    }
  }

  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      // The local session is cleared even if the network request fails.
    }
    state.user = null;
    state.projects = [];
    state.currentProject = null;
    state.structures = [];
    state.report = null;
    state.users = [];
    state.currentFiles = [];
    state.currentAudit = [];
    state.currentJobs = [];
    state.screeningCandidates = null;
    state.currentPocketJobs = [];
    state.pocketPredictions = null;
    state.pocketPredictionsJob = null;
    state.currentGromacsJobs = [];
    state.activeGromacsJobId = null;
    state.projectCandidates = [];
    state.currentAdmetJobs = [];
    state.admetResults = null;
    state.activeAdmetJobId = null;
    state.currentHdockJobs = [];
    state.activeHdockJobId = null;
    state.currentHaddockJobs = [];
    state.activeHaddockJobId = null;
    state.haddockModels = null;
    state.currentHits = [];
    state.haddockRanking = [];
    state.hitSelection = [];
    state.ui.exportFile = null;
    state.ui.pocketUploadFile = null;
    state.ui.gromacsResultFile = null;
    state.ui.admetUploadFile = null;
    state.ui.hdockFile = null;
    state.ui.haddockResultFile = null;
    state.integrations = [];
    state.routeToken += 1;
    state.ui.loginUsername = "";
    state.ui.loginPassword = "";
    window.location.hash = "#/overview";
    renderAuth();
  }

  function downloadReportJson() {
    if (!state.report) return;
    const blob = new Blob([JSON.stringify(state.report, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `report-snapshot-${state.report.project.code}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("真实报告 JSON 快照已下载。", "success");
  }

  function setUiPath(path, value) {
    const parts = path.split(".");
    let target = state.ui;
    for (let index = 0; index < parts.length - 1; index += 1) {
      target = target[parts[index]];
    }
    target[parts[parts.length - 1]] = value;
  }

  async function handleAction(action, dataset) {
    const project = state.currentProject;
    switch (action) {
      case "retry-boot":
        boot();
        break;
      case "retry-route":
        handleRoute();
        break;
      case "close-modal":
        closeModal();
        if (
          state.user &&
          state.route.name === "project" &&
          ["screening", "pocket", "gromacs", "admet", "hdock", "haddock"].includes(state.route.page)
        ) {
          rerenderCurrent();
        }
        break;
      case "open-sidebar":
        closePopovers();
        state.ui.sidebarOpen = true;
        rerenderCurrent();
        break;
      case "close-sidebar":
        state.ui.sidebarOpen = false;
        rerenderCurrent();
        break;
      case "toggle-project-menu":
        state.ui.projectMenuOpen = !state.ui.projectMenuOpen;
        state.ui.userMenuOpen = false;
        rerenderCurrent();
        break;
      case "toggle-user-menu":
        state.ui.userMenuOpen = !state.ui.userMenuOpen;
        state.ui.projectMenuOpen = false;
        rerenderCurrent();
        break;
      case "navigate-to":
        closePopovers();
        state.ui.sidebarOpen = false;
        navigate(dataset.hash || "#/overview");
        break;
      case "go-overview":
        navigate("#/overview");
        break;
      case "go-structure":
        if (project) navigate(routeHash(project.id, "structure"));
        break;
      case "go-pocket":
        if (project) navigate(routeHash(project.id, "pocket"));
        break;
      case "go-screening":
        if (project) navigate(routeHash(project.id, "screening"));
        break;
      case "go-haddock":
        if (project) navigate(routeHash(project.id, "haddock"));
        break;
      case "go-hits":
        if (project) navigate(routeHash(project.id, "hits"));
        break;
      case "switch-project":
        if (!dataset.projectId) break;
        closePopovers();
        navigate(
          routeHash(
            dataset.projectId,
            state.route.name === "project" ? state.route.page : "home",
          ),
        );
        break;
      case "open-new-project":
        state.ui.newProject = {
          query: "",
          loading: false,
          error: "",
          mode: "",
          candidates: [],
          selectedIndex: -1,
          projectName: "",
        };
        openModal("newProject");
        break;
      case "create-project":
        await createProjectFromModal();
        break;
      case "select-structure":
        state.ui.selectedStructureId = dataset.id;
        state.lastContent = renderStructurePage(project);
        rerenderCurrent();
        break;
      case "refresh-structures":
        await refreshStructures(true);
        break;
      case "confirm-structure": {
        const selected = state.structures.find((item) => item.id === dataset.id);
        if (!selected) break;
        try {
          const data = await api(
            `/projects/${encodeURIComponent(project.id)}/structures/${encodeURIComponent(selected.id)}/confirm`,
            { method: "POST", json: {} },
          );
          state.currentProject = data.project;
          upsertProject(data.project);
          state.structures = state.structures.map((item) => ({
            ...item,
            confirmed: item.id === data.structure.id,
          }));
          state.ui.selectedStructureId = data.structure.id;
          await reloadCurrentProjectBundle(project.id);
          state.lastContent = renderStructurePage(state.currentProject);
          rerenderCurrent();
          toast(`结构 ${data.structure.id} 已确认为项目结构。`, "success");
        } catch (error) {
          toast(error.message || "确认结构失败", "error");
        }
        break;
      }
      case "open-new-user":
        state.ui.newUser = {
          username: "",
          displayName: "",
          email: "",
          role: "researcher",
          password: "",
        };
        openModal("newUser");
        break;
      case "toggle-user-role": {
        const user = state.users.find((item) => item.id === dataset.id);
        if (!user) break;
        const nextRole = user.role === "expert_admin" ? "researcher" : "expert_admin";
        await updateUser(
          user.id,
          { role: nextRole },
          `${user.displayName} 已设为${roleLabel(nextRole)}。`,
        );
        break;
      }
      case "toggle-user-active": {
        const user = state.users.find((item) => item.id === dataset.id);
        if (!user) break;
        await updateUser(
          user.id,
          { active: !user.active },
          `${user.displayName} 已${user.active ? "停用" : "启用"}。`,
        );
        break;
      }
      case "open-change-password":
        closePopovers();
        state.ui.passwordForm = {
          currentPassword: "",
          newPassword: "",
          confirmPassword: "",
        };
        openModal("changePassword");
        break;
      case "logout":
        await logout();
        break;
      case "ask-delete-file": {
        const file = state.currentFiles.find((item) => item.id === dataset.id);
        if (file) openModal("confirmDeleteFile", { file });
        break;
      }
      case "confirm-delete-file":
        await confirmDeleteFile(dataset.id);
        break;
      case "prepare-drugclip-material":
        await prepareDrugclipMaterial();
        break;
      case "open-export-upload":
        openScreeningExportUpload(dataset.id);
        break;
      case "view-screening-candidates":
        await viewScreeningCandidates(dataset.id);
        break;
      case "prepare-pocket-prediction":
        await preparePocketPrediction();
        break;
      case "open-pocket-output-upload":
        openPocketOutputUpload(dataset.id);
        break;
      case "view-pocket-predictions":
        await viewPocketPredictions(dataset.id);
        break;
      case "close-pocket-predictions":
        state.pocketPredictions = null;
        state.pocketPredictionsJob = null;
        state.lastContent = renderPocketPage(state.currentProject);
        rerenderCurrent();
        break;
      case "confirm-predicted-pocket":
        await confirmPredictedPocket(dataset.id);
        break;
      case "open-gromacs-result-upload":
        openGromacsResultUpload(dataset.id);
        break;
      case "view-gromacs-result":
        state.activeGromacsJobId = dataset.id;
        state.lastContent = renderGromacsPage(state.currentProject);
        rerenderCurrent();
        requestAnimationFrame(() => {
          document.querySelector(".gromacs-result-panel")?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        });
        break;
      case "open-admet-result-upload":
        openAdmetResultUpload(dataset.id);
        break;
      case "view-admet-results":
        await viewAdmetResults(dataset.id);
        break;
      case "open-hdock-upload":
        openHdockUpload(dataset.id, dataset.kind || "input", dataset.slot || "");
        break;
      case "view-hdock-result":
        viewHdockResult(dataset.id);
        break;
      case "open-haddock-result-upload":
        openHaddockResultUpload(dataset.id);
        break;
      case "view-haddock-models":
        await viewHaddockModels(dataset.id);
        break;
      case "confirm-hits":
        await confirmHits();
        break;
      case "refresh-boundaries": {
        const data = await api("/integrations/status");
        state.integrations = data.integrations;
        state.lastContent = renderBoundariesPage();
        rerenderCurrent();
        toast("真实模块状态已刷新。", "success");
        break;
      }
      case "print-report":
        window.print();
        break;
      case "export-report-json":
        downloadReportJson();
        break;
      default:
        break;
    }
  }

  function trapModalFocus(event) {
    const modal = document.querySelector("#modalRoot .modal");
    if (!modal) return;
    const focusable = [...modal.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )].filter((element) => {
      if (element.classList.contains("sr-only")) return false;
      const style = window.getComputedStyle(element);
      return style.display !== "none" && style.visibility !== "hidden";
    });
    if (!focusable.length) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  document.addEventListener("click", (event) => {
    const nav = event.target.closest("[data-nav-link]");
    if (nav) {
      closePopovers();
      state.ui.sidebarOpen = false;
      const href = nav.getAttribute("href") || "";
      if (href === window.location.hash) {
        event.preventDefault();
        handleRoute();
      }
      return;
    }
    const actionElement = event.target.closest("[data-action]");
    if (actionElement) {
      event.preventDefault();
      void handleAction(actionElement.dataset.action, actionElement.dataset).catch((error) => {
        toast(error.message || "操作失败", "error");
      });
      return;
    }
    if (event.target.matches?.("[data-backdrop]")) {
      if (!state.ui.modalBusy) closeModal();
      return;
    }
    if (
      (state.ui.projectMenuOpen || state.ui.userMenuOpen) &&
      !event.target.closest(".project-switch-wrap") &&
      !event.target.closest(".popover-wrap")
    ) {
      closePopovers();
      rerenderCurrent();
    }
  });

  document.addEventListener("input", (event) => {
    const key = event.target.dataset?.ui;
    if (key && event.target.tagName !== "SELECT") setUiPath(key, event.target.value);
  });

  document.addEventListener("change", (event) => {
    const target = event.target;
    const key = target.dataset?.ui;
    if (key && target.tagName === "SELECT") setUiPath(key, target.value);
    if (target.dataset.change === "target-candidate") {
      const index = Number(target.value);
      state.ui.newProject.selectedIndex = index;
      const selected = state.ui.newProject.candidates[index];
      if (selected) state.ui.newProject.projectName = `${selected.gene || selected.name} 筛选项目`;
      renderModal();
      return;
    }
    if (target.dataset.change === "file-input") {
      state.ui.selectedFileName = target.files?.[0]?.name || "";
      const label = document.getElementById("fileInputLabel");
      if (label) label.textContent = state.ui.selectedFileName || "点击选择文件（最大 50 MB）";
      return;
    }
    if (target.dataset.change === "export-file-input") {
      state.ui.exportFile = target.files?.[0] || null;
      state.ui.exportFileName = state.ui.exportFile?.name || "";
      state.ui.modalError = "";
      renderModal();
      return;
    }
    if (target.dataset.change === "pocket-output-input") {
      state.ui.pocketUploadFile = target.files?.[0] || null;
      state.ui.pocketUploadName = state.ui.pocketUploadFile?.name || "";
      state.ui.modalError = "";
      renderModal();
      return;
    }
    if (target.dataset.change === "gromacs-result-input") {
      state.ui.gromacsResultFile = target.files?.[0] || null;
      state.ui.gromacsResultName = state.ui.gromacsResultFile?.name || "";
      state.ui.modalError = "";
      renderModal();
      return;
    }
    if (target.dataset.change === "admet-result-input") {
      state.ui.admetUploadFile = target.files?.[0] || null;
      state.ui.admetUploadName = state.ui.admetUploadFile?.name || "";
      state.ui.modalError = "";
      renderModal();
      return;
    }
    if (target.dataset.change === "hdock-file-input") {
      state.ui.hdockFile = target.files?.[0] || null;
      state.ui.hdockFileName = state.ui.hdockFile?.name || "";
      state.ui.modalError = "";
      renderModal();
      return;
    }
    if (target.dataset.change === "haddock-result-input") {
      state.ui.haddockResultFile = target.files?.[0] || null;
      state.ui.haddockResultName = state.ui.haddockResultFile?.name || "";
      state.ui.modalError = "";
      renderModal();
      return;
    }
    if (target.dataset.change === "screening-candidate-select") {
      void setScreeningCandidateSelection(target.dataset.id, target.checked);
      return;
    }
    if (target.dataset.change === "hit-select") {
      const id = target.dataset.id;
      const selected = new Set(state.hitSelection || []);
      if (target.checked) {
        if (selected.size >= 3) {
          target.checked = false;
          toast("最多确认 3 个苗头化合物，请先取消 1 个。", "error");
          return;
        }
        selected.add(id);
      } else {
        selected.delete(id);
      }
      state.hitSelection = [...selected];
      state.lastContent = renderHitsPage(state.currentProject);
      rerenderCurrent();
    }
  });

  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (form.id === "loginForm") {
      event.preventDefault();
      const username = String(state.ui.loginUsername || "").trim();
      const password = String(state.ui.loginPassword || "");
      if (!username || !password) {
        state.ui.loginError = "请输入用户名和密码";
        renderAuth();
        return;
      }
      state.ui.loginLoading = true;
      state.ui.loginError = "";
      renderAuth();
      void api("/auth/login", {
        method: "POST",
        json: { username, password },
        skipAuthReload: true,
      })
        .then(async (data) => {
          state.user = data.user;
          state.ui.loginLoading = false;
          state.ui.loginPassword = "";
          state.ui.loginError = "";
          toast(`欢迎回来，${data.user.displayName}。`, "success");
          if (window.location.hash && window.location.hash !== "#/overview") {
            await handleRoute();
          } else {
            navigate("#/overview");
          }
        })
        .catch((error) => {
          state.ui.loginLoading = false;
          state.ui.loginError = error.message || "登录失败";
          renderAuth();
        });
      return;
    }
    if (form.id === "newProjectSearchForm") {
      event.preventDefault();
      searchNewProjectTarget();
      return;
    }
    if (form.id === "createUserForm") {
      event.preventDefault();
      createInternalUser();
      return;
    }
    if (form.id === "changePasswordForm") {
      event.preventDefault();
      changeOwnPassword();
      return;
    }
    if (form.id === "pocketForm") {
      event.preventDefault();
      saveManualPocket();
      return;
    }
    if (form.id === "uploadForm") {
      event.preventDefault();
      uploadSelectedFile();
      return;
    }
    if (form.id === "screeningJobForm") {
      event.preventDefault();
      saveScreeningJob();
      return;
    }
    if (form.id === "exportUploadForm") {
      event.preventDefault();
      uploadScreeningExport();
      return;
    }
    if (form.id === "pocketOutputForm") {
      event.preventDefault();
      uploadPocketOutput();
      return;
    }
    if (form.id === "gromacsJobForm") {
      event.preventDefault();
      prepareGromacsPackage();
      return;
    }
    if (form.id === "gromacsResultForm") {
      event.preventDefault();
      uploadGromacsResult();
      return;
    }
    if (form.id === "admetJobForm") {
      event.preventDefault();
      prepareAdmetJob();
      return;
    }
    if (form.id === "admetResultForm") {
      event.preventDefault();
      uploadAdmetResult();
      return;
    }
    if (form.id === "hdockJobForm") {
      event.preventDefault();
      prepareHdockJob();
      return;
    }
    if (form.id === "hdockUploadForm") {
      event.preventDefault();
      uploadHdockFile();
      return;
    }
    if (form.id === "haddockJobForm") {
      event.preventDefault();
      prepareHaddockJob();
      return;
    }
    if (form.id === "haddockResultForm") {
      event.preventDefault();
      uploadHaddockResult();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (state.ui.modal) {
        if (!state.ui.modalBusy) closeModal();
        return;
      }
      if (state.ui.sidebarOpen) {
        state.ui.sidebarOpen = false;
        rerenderCurrent();
        return;
      }
      if (state.ui.projectMenuOpen || state.ui.userMenuOpen) {
        closePopovers();
        rerenderCurrent();
      }
      return;
    }
    if (event.key === "Tab" && state.ui.modal) trapModalFocus(event);
  });

  window.addEventListener("hashchange", () => {
    if (state.user) handleRoute();
    else renderAuth();
  });

  if (!window.location.hash) {
    window.history.replaceState(null, "", "#/overview");
  }
  boot();
})();


