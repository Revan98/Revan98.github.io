// queries
import { normalizeNumericId } from "../shared/common.js";
import { supabaseSelectAll, supabaseRpc, FIRST_KVK_WITH_SUMS } from "./client.js";

const SCORING_KINGDOM = "2247";

function readSelection() {
  const params = new URLSearchParams(location.search);
  function numberParam(key) {
    if (!params.has(key)) return null;
    const value = normalizeNumericId(params.get(key));
    if (!value || Number(value) < 1 || !Number.isSafeInteger(Number(value)) || params.getAll(key).length !== 1) {
      throw new Error("Invalid kingdom or KvK in this link.");
    }
    return value;
  }
  const kvk = numberParam("kvk");
  // Older dashboard bookmarks only specified the KvK number.
  const kd = numberParam("kd") ?? (kvk ? SCORING_KINGDOM : null);
  return { kd, kvk };
}

async function listKingdoms() {
  const seasons = await supabaseSelectAll("kvks",
    "select=kingdom,kvk_number,name,is_latest&order=kingdom.asc,kvk_number.desc");
  const kingdoms = new Map();
  for (const season of seasons) {
    const id = normalizeNumericId(season.kingdom);
    if (!id || Number(id) < 1 || !Number.isSafeInteger(Number(id))) continue;
    if (!kingdoms.has(id)) kingdoms.set(id, { id, count: 0, latest: season });
    const kingdom = kingdoms.get(id);
    kingdom.count++;
    if (season.is_latest) kingdom.latest = season;
  }
  return [...kingdoms.values()].sort((a, b) => Number(a.id) - Number(b.id));
}

const kvkContext = {
  kd: null,
  scoring: null,
  kvkId: null,
  kvkNumber: null,
  kvkName: null,
  showHealed: false,
  lastSnapshotId: null,
  snapshotDates: [],
};

function listKvks(kingdomId) {
  return supabaseRpc("kvk_list", { p_kd: String(kingdomId) });
}

async function loadKvkContext(kingdomId, kvkNumber) {
  const context = await supabaseRpc("kvk_context", {
    p_kd: kingdomId,
    p_kvk: Number(kvkNumber),
  });
  if (!context) throw new Error(`Kingdom ${kingdomId} has no KvK ${kvkNumber}.`);

  const last = context.snapshots.find((snapshot) => snapshot.isLast === true);
  if (!last) throw new Error("This KvK has no final snapshot yet");

  Object.assign(kvkContext, {
    kd: kingdomId,
    scoring: kingdomId === SCORING_KINGDOM ? "dashboard" : kingdomId === "2552" ? "fixed" : "imported",
    kvkId: context.kvk.id,
    kvkNumber: context.kvk.kvkNumber,
    kvkName: context.kvk.name,
    showHealed: context.kvk.showHealed === true,
    lastSnapshotId: last.id,
    snapshotDates: context.snapshots.map((snapshot) => snapshot.date),
  });
  return kvkContext;
}

// Keep compatibility with other kingdoms that still supply scores in a spreadsheet.
async function loadImportedScores() {
  const fields = [
    "id:governor_id", "governor_names(name)", "killPointsDiff:kp_diff", "powerDiff:power_diff",
    "t4Diff:t4_diff", "t5Diff:t5_diff", "deadsDiff:deads_diff", "acclaim", ...(kvkContext.showHealed ? ["healed"] : []), "vacation", "status",
    "minDkp:min_dkp", "dkp", "dkpPercent:dkp_percent", "sumMinDkp:sum_min_dkp",
    "sumDkp:sum_dkp", "sumDkpPercent:sum_dkp_percent",
  ];
  const rows = await supabaseSelectAll("stats",
    `select=${fields.join(",")}&snapshot_id=eq.${kvkContext.lastSnapshotId}` +
    "&or=(vacation.is.null,vacation.not.ilike.YES)&order=governor_id.asc");
  return rows.map(({ governor_names, ...row }) => ({
    ...row, id: String(row.id), name: governor_names?.name ?? String(row.id),
    vacation: row.vacation ?? "NO", status: row.status ?? "OK",
    sumMinDkp: row.sumMinDkp ?? row.minDkp,
    sumDkp: row.sumDkp ?? row.dkp,
    sumDkpPercent: row.sumDkpPercent ?? row.dkpPercent,
  }));
}

function loadGovernorSeries(governorId) {
  return supabaseRpc("governor_series", {
    p_gov: Number(governorId),
    p_kvk_id: kvkContext.kvkId,
  });
}

let activePlayerBundle = null;

async function loadPlayerBundle(governorId, kingdomId = null) {
  const id = normalizeNumericId(governorId);
  if (!id) return null;
  return supabaseRpc("player_card", {
    p_gov: Number(id),
    p_kd: kingdomId,
    p_first_sums: FIRST_KVK_WITH_SUMS,
  });
}

function getPlayerBundle(governorId) {
  return activePlayerBundle?.id === normalizeNumericId(governorId) ? activePlayerBundle.bundle : null;
}

function detectKingdom(governorId) {
  return getPlayerBundle(governorId)?.kd ?? null;
}
function loadGovernorInfo(governorId) {
  return getPlayerBundle(governorId)?.info ?? null;
}
function getAccountType(governorId) {
  return getPlayerBundle(governorId)?.accType ?? null;
}
function loadCityHallLevel(governorId) {
  return getPlayerBundle(governorId)?.ch ?? null;
}
function resolveFarmMainId(governorId) {
  const bundle = getPlayerBundle(governorId);
  return bundle ? String(bundle.mainId) : null;
}
function loadGovernorFarms(governorId) {
  return getPlayerBundle(governorId)?.farms ?? [];
}
function getGovernorFarmIds(governorId) {
  return loadGovernorFarms(governorId).map((farm) => farm.id);
}
function loadFarmOwner(governorId) {
  return getPlayerBundle(governorId)?.owner ?? null;
}
function loadGovernorHistory(governorId) {
  return getPlayerBundle(governorId)?.history ?? [];
}
function loadFarmKvKStats(governorId) {
  return getPlayerBundle(governorId)?.farmKvK ?? [];
}
function loadGovernorEquipment(governorId) {
  return getPlayerBundle(governorId)?.equipment ?? null;
}
function loadGovernorArmaments(governorId) {
  return getPlayerBundle(governorId)?.armaments ?? null;
}
function loadGovernorSkins(governorId) {
  return getPlayerBundle(governorId)?.skins ?? null;
}
function loadPlayerProfile(governorId) {
  return getPlayerBundle(governorId)?.profile ?? null;
}
function loadScanStats(governorId) {
  return getPlayerBundle(governorId)?.scan ?? null;
}

const sharedBindings = {
  get activePlayerBundle() { return activePlayerBundle; },
  set activePlayerBundle(value) { activePlayerBundle = value; },
};

export { readSelection, listKingdoms, kvkContext, listKvks, loadKvkContext, loadImportedScores, loadGovernorSeries, activePlayerBundle, loadPlayerBundle, detectKingdom, loadGovernorInfo, getAccountType, loadCityHallLevel, resolveFarmMainId, loadGovernorFarms, loadFarmOwner, loadGovernorHistory, loadFarmKvKStats, loadGovernorEquipment, loadGovernorArmaments, loadGovernorSkins, loadPlayerProfile, loadScanStats, sharedBindings };
