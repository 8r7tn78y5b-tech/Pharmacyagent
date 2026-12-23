const config = require("./config");

class IntegrationError extends Error {
  constructor(message, { code = "INTEGRATION_ERROR", status = 502, source = "external", upstreamStatus = null } = {}) {
    super(message);
    this.name = "IntegrationError";
    this.code = code;
    this.status = status;
    this.source = source;
    this.upstreamStatus = upstreamStatus;
  }
}

const cache = new Map();
const inFlight = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;
const USER_AGENT = "ShaiyanInternal/1.0 (research workflow; Node.js)";

const INTEGRATION_DEFINITIONS = [
  {
    key: "uniprot",
    name: "UniProt REST",
    category: "public_data",
    status: "connected",
    mode: "live",
    description: "真实检索公开蛋白名称、基因、物种与 UniProt 编号。",
    sourceUrl: "https://rest.uniprot.org",
  },
  {
    key: "rcsb_pdb",
    name: "RCSB PDB",
    category: "public_data",
    status: "connected",
    mode: "live",
    description: "读取 UniProt 中的 PDB 交叉引用，并用 RCSB Data API 获取实验方法、分辨率与标题。",
    sourceUrl: "https://www.rcsb.org",
  },
  {
    key: "alphafold",
    name: "AlphaFold DB",
    category: "public_data",
    status: "connected",
    mode: "live",
    description: "按 UniProt 编号读取 AlphaFold 预测模型元数据；预测结构必须人工确认。",
    sourceUrl: "https://alphafold.ebi.ac.uk",
  },
  {
    key: "pocket_prediction",
    name: "自动口袋预测 · fpocket / P2Rank 半自动",
    category: "calculation",
    status: "manual_bridge",
    mode: "manual_bridge",
    description:
      "系统准备真实结构 PDB；研究人员在外部运行 fpocket 或 P2Rank 并回传输出，后端解析口袋、残基与指标后由研究人员确认。",
  },
  {
    key: "genomescreendb",
    name: "GenomeScreenDB · DrugCLIP 半自动",
    category: "screening",
    status: "manual_bridge",
    mode: "manual_bridge",
    description:
      "系统准备结构材料与提交清单；研究人员自行登录 DrugCLIP 官网完成 Drug The Whole Genome 筛选并回传导出文件。系统不保存账号、不调用私有接口。",
    sourceUrl: "https://drugclip.com/index",
  },
  {
    key: "admetlab",
    name: "ADMETlab 3.0 · 半自动人工桥接",
    category: "prediction",
    status: "manual_bridge",
    mode: "manual_bridge",
    description:
      "网站导出已选候选 SMILES；研究人员自行在 ADMETlab 3.0 官网提交并回传预测表，后端按编号或 SMILES 合并、标记未匹配行并归档。",
    sourceUrl: "https://admetlab3.scbdd.com/",
  },
  {
    key: "haddock",
    name: "公共 HADDOCK · 半自动人工桥接",
    category: "docking",
    status: "manual_bridge",
    mode: "manual_bridge",
    description:
      "系统为已选候选准备结构、SMILES、口袋约束说明与清单；研究人员自行在公共 HADDOCK 逐个提交并回传结果包，后端解析模型、score 与簇。",
    sourceUrl: "https://wenmr.science.uu.nl/haddock2.4/",
  },
  {
    key: "hdock",
    name: "公共 HDOCK · 半自动人工桥接",
    category: "docking",
    status: "manual_bridge",
    mode: "manual_bridge",
    description:
      "蛋白质–蛋白质或蛋白质–核酸独立路线；记录两个组分并上传结构文件，研究人员自行提交公共 HDOCK 后回传评分表/归档，后端单独解析且不与小分子排名混用。",
    sourceUrl: "https://hdock.phys.hust.edu.cn/",
  },
  {
    key: "gromacs",
    name: "GROMACS · 半自动 Linux 验证",
    category: "simulation",
    status: "manual_bridge",
    mode: "manual_bridge",
    description:
      "系统生成标准半自动输入包、运行/分析脚本与草案参数；研究人员在课题组 Linux 计算器运行并回传标准 .log/.xvg 结果，后端解析归档。",
  },
];

function getIntegrationStatuses() {
  return INTEGRATION_DEFINITIONS.map((item) => ({ ...item }));
}

function getIntegration(key) {
  return INTEGRATION_DEFINITIONS.find((item) => item.key === key) || null;
}

async function fetchJson(url, { source, timeout = config.INTEGRATION_TIMEOUT_MS } = {}) {
  let response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": USER_AGENT,
      },
      signal: AbortSignal.timeout(timeout),
    });
  } catch (error) {
    const reason = error?.name === "TimeoutError" ? "请求超时" : "网络连接失败";
    throw new IntegrationError(`${source || "外部服务"}${reason}`, {
      code: "UPSTREAM_UNAVAILABLE",
      status: 502,
      source: source || "external",
    });
  }
  if (!response.ok) {
    const code = response.status === 404 ? "UPSTREAM_NOT_FOUND" : "UPSTREAM_ERROR";
    throw new IntegrationError(`${source || "外部服务"}返回 HTTP ${response.status}`, {
      code,
      status: response.status === 404 ? 404 : 502,
      source: source || "external",
      upstreamStatus: response.status,
    });
  }
  try {
    return await response.json();
  } catch {
    throw new IntegrationError(`${source || "外部服务"}返回了无法解析的数据`, {
      code: "UPSTREAM_INVALID_RESPONSE",
      status: 502,
      source: source || "external",
    });
  }
}

async function cachedFetch(key, loader) {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value;
  if (inFlight.has(key)) return inFlight.get(key);
  const promise = loader()
    .then((value) => {
      cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
      return value;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}

async function fetchText(url, { source = "external", timeout = config.INTEGRATION_TIMEOUT_MS } = {}) {
  let response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(timeout),
    });
  } catch (error) {
    const reason = error?.name === "TimeoutError" ? "请求超时" : "网络连接失败";
    throw new IntegrationError(`${source}${reason}`, {
      code: "UPSTREAM_UNAVAILABLE",
      status: 502,
      source,
    });
  }
  if (!response.ok) {
    throw new IntegrationError(`${source}返回 HTTP ${response.status}`, {
      code: response.status === 404 ? "UPSTREAM_NOT_FOUND" : "UPSTREAM_ERROR",
      status: response.status === 404 ? 404 : 502,
      source,
      upstreamStatus: response.status,
    });
  }
  return response.text();
}

function normalizeUniProt(record) {
  const description = record.proteinDescription || {};
  const name =
    description.recommendedName?.fullName?.value ||
    description.submissionNames?.[0]?.fullName?.value ||
    record.uniProtkbId ||
    record.primaryAccession;
  const gene = record.genes?.[0]?.geneName?.value || record.genes?.[0]?.orderedLocusNames?.[0]?.value || "";
  const pdbCount = (record.uniProtKBCrossReferences || []).filter((item) => item.database === "PDB").length;
  const entryType = record.entryType || "";
  return {
    accession: record.primaryAccession,
    uniprotId: record.uniProtkbId || "",
    name,
    gene,
    organism: record.organism?.scientificName || "未知物种",
    taxonId: record.organism?.taxonId || null,
    length: record.sequence?.length || null,
    reviewed: /^UniProtKB reviewed/i.test(entryType),
    entryType,
    pdbCount,
    functionSummary:
      record.comments?.find((item) => item.commentType === "FUNCTION")?.texts?.[0]?.value || "",
    sourceUrl: `https://www.uniprot.org/uniprotkb/${record.primaryAccession}/entry`,
  };
}

async function getUniProtRecord(accession) {
  const normalized = String(accession || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{3,16}$/.test(normalized)) {
    throw new IntegrationError("UniProt 编号格式不正确", {
      code: "INVALID_ACCESSION",
      status: 400,
      source: "UniProt",
    });
  }
  return cachedFetch(`uniprot:${normalized}`, () =>
    fetchJson(`https://rest.uniprot.org/uniprotkb/${encodeURIComponent(normalized)}.json`, {
      source: "UniProt",
    }),
  );
}

async function getRcsbEntry(entryId) {
  const normalized = String(entryId || "").trim().toUpperCase();
  return cachedFetch(`rcsb:entry:${normalized}`, () =>
    fetchJson(`https://data.rcsb.org/rest/v1/core/entry/${encodeURIComponent(normalized)}`, {
      source: "RCSB PDB",
    }),
  );
}

async function getRcsbPolymerEntity(entryId, entityId) {
  return cachedFetch(`rcsb:entity:${entryId}:${entityId}`, () =>
    fetchJson(
      `https://data.rcsb.org/rest/v1/core/polymer_entity/${encodeURIComponent(entryId)}/${encodeURIComponent(entityId)}`,
      { source: "RCSB PDB" },
    ),
  );
}

async function getAlphaFoldPrediction(accession) {
  const normalized = String(accession || "").trim().toUpperCase();
  return cachedFetch(`alphafold:${normalized}`, () =>
    fetchJson(`https://alphafold.ebi.ac.uk/api/prediction/${encodeURIComponent(normalized)}`, {
      source: "AlphaFold DB",
    }),
  );
}

async function resolvePdbCode(code) {
  const normalized = String(code || "").trim().toUpperCase();
  let entry;
  try {
    entry = await getRcsbEntry(normalized);
  } catch (error) {
    if (error.upstreamStatus === 404) {
      throw new IntegrationError(`PDB 中不存在结构 ${normalized}`, {
        code: "TARGET_NOT_FOUND",
        status: 404,
        source: "RCSB PDB",
      });
    }
    throw error;
  }
  const entityIds = entry.rcsb_entry_container_identifiers?.polymer_entity_ids || [];
  if (!entityIds.length) {
    throw new IntegrationError(`结构 ${normalized} 中没有可映射的聚合物实体`, {
      code: "PDB_NO_UNIPROT",
      status: 422,
      source: "RCSB PDB",
    });
  }
  const entity = await getRcsbPolymerEntity(normalized, entityIds[0]);
  const identifiers = entity.rcsb_polymer_entity_container_identifiers || {};
  const accession =
    identifiers.uniprot_ids?.[0] ||
    identifiers.reference_sequence_identifiers?.find((item) => item.database_name === "UniProt")
      ?.database_accession;
  if (!accession) {
    throw new IntegrationError(`结构 ${normalized} 未关联 UniProt 靶点`, {
      code: "PDB_NO_UNIPROT",
      status: 422,
      source: "RCSB PDB",
    });
  }
  const record = await getUniProtRecord(accession);
  return {
    ...normalizeUniProt(record),
    matchedPdb: normalized,
    pdbTitle: entry.struct?.title || "",
  };
}

async function searchTargets(query) {
  const value = String(query || "").trim();
  if (!value) {
    throw new IntegrationError("请输入蛋白名称、基因、UniProt 或 PDB 编号", {
      code: "EMPTY_QUERY",
      status: 400,
      source: "UniProt",
    });
  }
  if (value.length > 120) {
    throw new IntegrationError("查询内容过长，请控制在 120 个字符以内", {
      code: "QUERY_TOO_LONG",
      status: 400,
      source: "UniProt",
    });
  }

  if (/^[1-9][A-Za-z0-9]{3}$/.test(value)) {
    const candidate = await resolvePdbCode(value);
    return { mode: "pdb", query: value, candidates: [candidate] };
  }

  if (/^[A-Za-z0-9]{6,10}$/.test(value)) {
    try {
      const record = await getUniProtRecord(value);
      return {
        mode: "uniprot",
        query: value,
        candidates: [normalizeUniProt(record)],
      };
    } catch (error) {
      if (error.upstreamStatus !== 404) throw error;
    }
  }

  const url =
    "https://rest.uniprot.org/uniprotkb/search?" +
    new URLSearchParams({
      query: value,
      format: "json",
      size: "8",
      fields: "accession,id,protein_name,gene_names,organism_name,length",
    }).toString();
  const payload = await cachedFetch(`uniprot:search:${value.toLowerCase()}`, () =>
    fetchJson(url, { source: "UniProt" }),
  );
  const candidates = (payload.results || [])
    .map(normalizeUniProt)
    .sort((a, b) => {
      const humanA = a.organism === "Homo sapiens" ? 0 : 1;
      const humanB = b.organism === "Homo sapiens" ? 0 : 1;
      if (humanA !== humanB) return humanA - humanB;
      if (a.reviewed !== b.reviewed) return a.reviewed ? -1 : 1;
      return String(a.accession).localeCompare(String(b.accession));
    })
    .slice(0, 8);
  if (!candidates.length) {
    throw new IntegrationError("UniProt 中没有找到匹配的公开靶点", {
      code: "TARGET_NOT_FOUND",
      status: 404,
      source: "UniProt",
    });
  }
  return { mode: "uniprot", query: value, candidates };
}

function propertyMap(crossReference) {
  const map = {};
  for (const property of crossReference.properties || []) {
    if (property.key && property.value !== undefined) map[property.key] = property.value;
  }
  return map;
}

function normalizePdbCandidate(crossReference, entry = null) {
  const props = propertyMap(crossReference);
  const info = entry?.rcsb_entry_info || {};
  const resolutionValue =
    info.resolution_combined?.[0] ??
    (props.Resolution ? Number.parseFloat(String(props.Resolution)) : null);
  const resolutionNumber = Number.isFinite(Number(resolutionValue)) ? Number(resolutionValue) : null;
  const method = props.Method || info.experimental_method || "实验结构";
  const highQuality = resolutionNumber !== null && resolutionNumber <= 3.5;
  const releaseDate = entry?.rcsb_accession_info?.initial_release_date?.slice(0, 10) || "";
  const revisionDate = entry?.rcsb_accession_info?.revision_date?.slice(0, 10) || "";
  const nonPolymerCount = info.nonpolymer_entity_count ?? 0;
  const chains = props.Chains || "见结构记录";
  return {
    id: crossReference.id.toUpperCase(),
    source: "RCSB PDB",
    method,
    resolution: resolutionNumber !== null ? `${resolutionNumber.toFixed(2)} Å` : "未提供",
    grade: highQuality ? "green" : "yellow",
    gradeLabel: highQuality ? "实验结构 · 可优先评估" : "实验结构 · 需人工确认",
    title: entry?.struct?.title || `${crossReference.id.toUpperCase()} 实验结构`,
    chains,
    coverage: `链段 ${chains}`,
    ligands: nonPolymerCount > 0 ? `${nonPolymerCount} 个非聚合物实体` : "未记录非聚合物实体",
    url: `https://www.rcsb.org/structure/${crossReference.id.toUpperCase()}`,
    note: highQuality
      ? "来自 UniProt PDB 交叉引用与 RCSB 实时元数据。分辨率较好，但仍需核对配体、口袋完整性与适用性。"
      : "来自 UniProt PDB 交叉引用与 RCSB 实时元数据。分辨率或实验方法需要研究人员进一步判断。",
    metadata: {
      resolutionNumber,
      releaseDate,
      revisionDate,
      nonPolymerCount,
      polymerEntityCount: info.polymer_entity_count ?? null,
      depositedAtomCount: info.deposited_atom_count ?? null,
      experimentalMethod: info.experimental_method || method,
      pdbId: crossReference.id.toUpperCase(),
    },
  };
}

function normalizeAlphaFoldCandidate(accession, predictions, target) {
  const list = Array.isArray(predictions) ? predictions : [];
  const item = list.find((entry) => String(entry.uniprotAccession).toUpperCase() === accession) || list[0];
  if (!item) return null;
  const entryId = item.entryId || `AF-${accession}-F1`;
  return {
    id: entryId,
    source: "AlphaFold DB",
    method: "预测模型",
    resolution: "不适用",
    grade: "yellow",
    gradeLabel: "预测结构 · 需专家确认",
    title: `AlphaFold 预测模型 · ${target.gene || target.name}`,
    chains: "单链",
    coverage: target.length ? `全长（${target.length} aa，预测）` : "全长（预测）",
    ligands: "无（预测模型）",
    url: `https://alphafold.ebi.ac.uk/entry/${accession}`,
    note: "AlphaFold 预测模型没有共晶配体，口袋必须由专家人工判断；普通研究人员不能单独确认黄灯结构。",
    metadata: {
      accession,
      entryId,
      latestVersion: item.latestVersion ?? null,
      modelCreatedDate: item.modelCreatedDate || null,
      globalMetricValue: item.globalMetricValue ?? null,
      pdbUrl: item.pdbUrl || null,
      cifUrl: item.cifUrl || null,
      provider: "AlphaFold DB",
    },
  };
}

async function getStructureCandidates(project) {
  const accession = project.target_accession;
  const record = await getUniProtRecord(accession);
  const target = normalizeUniProt(record);
  const refs = (record.uniProtKBCrossReferences || []).filter((item) => item.database === "PDB");
  const sortedRefs = [...refs].sort((a, b) => {
    const ay = Number.parseFloat(propertyMap(a).Resolution);
    const by = Number.parseFloat(propertyMap(b).Resolution);
    const av = Number.isFinite(ay) ? ay : 999;
    const bv = Number.isFinite(by) ? by : 999;
    if (av !== bv) return av - bv;
    return String(a.id).localeCompare(String(b.id));
  });
  const selectedRefs = sortedRefs.slice(0, 8);
  const warnings = [];

  const entryResults = await Promise.allSettled(
    selectedRefs.map((ref) => getRcsbEntry(ref.id)),
  );
  const experimental = selectedRefs.map((ref, index) => {
    const result = entryResults[index];
    if (result.status === "rejected") {
      warnings.push(`RCSB ${ref.id} 详情读取失败，已保留 UniProt 交叉引用字段。`);
      return normalizePdbCandidate(ref, null);
    }
    return normalizePdbCandidate(ref, result.value);
  });

  let predicted = null;
  try {
    const predictions = await getAlphaFoldPrediction(accession);
    predicted = normalizeAlphaFoldCandidate(accession, predictions, target);
    if (!predicted) warnings.push("AlphaFold DB 没有返回该 UniProt 编号的预测模型。");
  } catch (error) {
    warnings.push(
      error.upstreamStatus === 404
        ? "AlphaFold DB 暂无该靶点的预测模型。"
        : `AlphaFold DB 查询失败：${error.message}`,
    );
  }

  const candidates = predicted ? [...experimental, predicted] : experimental;
  return {
    fetchedAt: new Date().toISOString(),
    target,
    pdbReferenceCount: refs.length,
    shownExperimentalCount: experimental.length,
    warnings,
    candidates,
  };
}

module.exports = {
  IntegrationError,
  getIntegrationStatuses,
  getIntegration,
  searchTargets,
  getUniProtRecord,
  getRcsbEntry,
  getAlphaFoldPrediction,
  normalizeUniProt,
  getStructureCandidates,
  fetchText,
};
