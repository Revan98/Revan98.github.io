// imports
import "../shared/common.js";
import "../data/config.js";
import "../data/client.js";
import { supabaseUser, supabaseRpc, supabaseSignOut, supabaseSignIn } from "../data/client.js";
import { importToText, importToInt, showToast } from "../shared/common.js";

const loginCard = document.getElementById("login-card");
const importCard = document.getElementById("import-card");
const loginEmail = document.getElementById("login-email");
const loginPassword = document.getElementById("login-password");
const loginButton = document.getElementById("login-btn");
const loginStatus = document.getElementById("login-status");
const signedInAs = document.getElementById("signed-in-as");
const logoutButton = document.getElementById("logout-btn");
const authStatus = document.getElementById("auth-status");

let importIsAdmin = false;
const ROWS_PER_REQUEST = 1500;

function setStatus(element, text, kind = "") {
  element.textContent = text;
  element.className = "muted" + (kind ? ` kvk-status-${kind}` : "");
}

function todayIso() {
  const now = new Date();
  const padTwoDigits = (number) => String(number).padStart(2, "0");
  return `${now.getFullYear()}-${padTwoDigits(now.getMonth() + 1)}-${padTwoDigits(now.getDate())}`;
}

async function readWorkbook(file) {
  const bytes = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
  return XLSX.read(bytes, { type: "array" });
}

async function refreshAuthUi() {
  const user = supabaseUser();
  loginCard.style.display = user ? "none" : "";
  importCard.style.display = user ? "" : "none";
  importIsAdmin = false;
  if (user) {
    signedInAs.textContent = user.email;
    setStatus(authStatus, "Checking your access…");
    try {
      importIsAdmin = (await supabaseRpc("is_kvk_admin", {}, { auth: true })) === true;
      setStatus(
        authStatus,
        importIsAdmin ? "" : "This account is not allowed to import data.",
        importIsAdmin ? "" : "err",
      );
    } catch (event) {
      supabaseSignOut();
      setStatus(loginStatus, event.message, "err");
      await refreshAuthUi();
      return;
    }
  }
  document.dispatchEvent(new CustomEvent("import-auth"));
}

async function signIn() {
  const email = loginEmail.value.trim();
  const password = loginPassword.value;
  if (!email || !password) {
    setStatus(loginStatus, "Enter your email and password.", "err");
    return;
  }
  loginButton.disabled = true;
  setStatus(loginStatus, "Signing in…");
  try {
    await supabaseSignIn(email, password);
    loginPassword.value = "";
    setStatus(loginStatus, "");
    await refreshAuthUi();
  } catch (event) {
    setStatus(loginStatus, event.message, "err");
  } finally {
    loginButton.disabled = false;
  }
}

loginButton.addEventListener("click", signIn);
loginPassword.addEventListener("keydown", (event) => {
  if (event.key === "Enter") signIn();
});
logoutButton.addEventListener("click", () => {
  supabaseSignOut();
  refreshAuthUi();
});

document.querySelectorAll(".import-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".import-tab").forEach((otherTab) => otherTab.classList.toggle("active", otherTab === tab));
    document
      .querySelectorAll(".import-panel")
      .forEach((panel) => panel.classList.toggle("active", panel.id === `panel-${tab.dataset.tab}`));
  });
});

refreshAuthUi();


const kingdomInput = document.getElementById("kvk-kingdom");
const numberInput = document.getElementById("kvk-number");
const nameInput = document.getElementById("kvk-name");
const fileInput = document.getElementById("kvk-file");
const importButton = document.getElementById("kvk-import-btn");
const progressElement = document.getElementById("kvk-progress");
const statusElement = document.getElementById("kvk-status");
const snapshotDate = document.getElementById("kvk-date");
const dashboardLink = document.getElementById("kvk-dashboard-link");

let importing = false;

function importHeader(header) {
  const name = String(header ?? "").trim();
  if (/^power[ _]*diff$/i.test(name)) return "Power diff";
  if (/^healed$/i.test(name)) return "Healed";
  return /^acclaim$/i.test(name) ? "Acclaim" : name;
}

function headerMap(headers) {
  const rowsByKey = {};
  headers.forEach((header, index) => {
    const key = importHeader(header);
    if (key) rowsByKey[key] = index;
  });
  return rowsByKey;
}

function rowValue(row, headers, columnName) {
  const index = headers[columnName];
  return index === undefined ? undefined : importToText(row[index], null);
}

// Missing headers are omitted. Only explicit blanks can clear a stored value.
// Older clients also sent null for missing headers, so mark intentional clears.
function prepareImportRow(row) {
  const blankFields = Object.keys(row).filter((key) => row[key] === null);
  return blankFields.length ? { ...row, blankFields } : row;
}

function normalizeImportDate(sheetName) {
  const name = String(sheetName).trim();
  let isoDate = name;
  if (/^\d{2}_\d{2}_\d{4}$/.test(name)) {
    const [day, month, year] = name.split("_");
    isoDate = `${year}-${month}-${day}`;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const date = new Date(isoDate);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === isoDate ? isoDate : null;
}

function optionalStat(row, headers, name, id, sheet) {
  const raw = rowValue(row, headers, name);
  if (raw == null) return raw;
  const value = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw)
    ? Number(raw.replaceAll(",", "")) : NaN;
  if (!Number.isSafeInteger(value) || (name === "Power" && value < 0)) {
    const where = sheet ? ` on sheet "${sheet}"` : "";
    throw new Error(`Invalid ${name} for ID ${id}${where}.`);
  }
  return value;
}

// All dated imports distinguish omitted values from recorded zeros.
function toStatRow(row, headers, sheet) {
  const cell = (name) => rowValue(row, headers, name);
  const id = importToInt(cell("ID"));
  if (!id) return null;
  const integer = (name) => optionalStat(row, headers, name, id, sheet);
  const ratio = (name) => {
    const raw = cell(name);
    if (raw == null) return raw;
    const value = Number(raw.replace(",", ".").replace(/%$/, ""));
    if (!Number.isFinite(value)) return undefined;
    return raw.endsWith("%") ? value / 100 : value;
  };
  return {
    id, name: cell("Name"), power: integer("Power"), kp: integer("Killpoints"),
    t4: integer("T4 Kills"), t5: integer("T5 Kills"), deads: integer("Deads"),
    powerDiff: integer("Power diff"), kpDiff: integer("KP gained"),
    t4Diff: integer("T4 gained"), t5Diff: integer("T5 gained"), deadsDiff: integer("Deads gained"),
    minDkp: integer("Min DKP"), dkp: integer("DKP"), dkpPercent: ratio("DKP%"),
    sumMinDkp: integer("Sum Min DKP"), sumDkp: integer("Sum DKP"), sumDkpPercent: ratio("Sum DKP%"),
    vacation: cell("Vacation"), status: cell("Status"), acclaim: integer("Acclaim"), healed: integer("Healed"),
  };
}

function lilithReportInfo(fileName) {
  const match = /^(\d+)_(\d{8})_(\d{8})_statsExport(?:\s*\(\d+\))?\.xlsx$/i.exec(fileName);
  if (!match) return null;
  const day = (s) => normalizeImportDate(s.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3"));
  return { kingdom: match[1], start: day(match[2]), end: day(match[3]) };
}

// Lilith reports contain gains for the selected period, even under "Total Kill Points".
function lilithRows(raw) {
  const labels = (raw[0] || []).map((s) => importHeader(s).toLowerCase());
  const fields = {
    governor_id: "Character ID", name: "Username", power: "Power", kp_diff: "Total Kill Points",
    t4_diff: "T4 Kills", t5_diff: "T5 Kills", dead_t4: "T4 Deaths", dead_t5: "T5 Deaths",
    power_diff: "Power diff", acclaim: "Acclaim", healed: "Healed",
    max_power: "Highest Power", collect: "Resources Gathered", help: "Alliance Helps",
    t1: "T1 Kills", t2: "T2 Kills", t3: "T3 Kills",
    dead_t1: "T1 Deaths", dead_t2: "T2 Deaths", dead_t3: "T3 Deaths",
  };
  const required = new Set(["governor_id", "name", "power", "kp_diff", "t4_diff", "t5_diff", "dead_t4", "dead_t5"]);
  const columns = Object.entries(fields).map(([key, label]) => {
    const header = label.toLowerCase();
    let index = labels.indexOf(header);
    if (key === "power" && index === -1) index = labels.indexOf("current power");
    if (index === -1 && required.has(key)) throw new Error(`Missing Lilith column "${label}".`);
    if (index !== -1 && labels.lastIndexOf(labels[index]) !== index) throw new Error(`Duplicate column "${label}".`);
    return { key, label, index };
  });
  const rows = [];
  const ids = new Set();
  for (let i = 1; i < raw.length; i++) {
    if (raw[i].every((v) => !importToText(v))) continue;
    const member = {};
    for (const { key, label, index } of columns) {
      if (index < 0) continue;
      const cell = importToText(raw[i][index]);
      if (!cell && !required.has(key)) {
        member[key] = null;
        continue;
      }
      if (key === "name" && cell) {
        member.name = cell;
        continue;
      }
      const unsigned = key === "power_diff" || key === "healed" ? cell.replace(/^-/, "") : cell;
      const value = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(unsigned) ? Number(cell.replaceAll(",", "")) : NaN;
      if (!Number.isSafeInteger(value) || (key === "governor_id" && !value)) {
        throw new Error(`Invalid or missing ${label} in row ${i + 1}.`);
      }
      member[key] = value;
    }
    if (ids.has(member.governor_id)) throw new Error(`Duplicate Character ID ${member.governor_id} in row ${i + 1}.`);
    ids.add(member.governor_id);
    rows.push(member);
  }
  if (!rows.length || rows.length > 5000) throw new Error("A Lilith report must contain 1 to 5,000 governors.");
  return rows;
}

function parseWorkbook(workbook, dashboard = false, singleDate = "", fileName = "", kingdom = "") {
  const snapshots = [];
  const problems = [];
  const report = lilithReportInfo(fileName);
  for (const sheet of workbook.SheetNames) {
    const raw = XLSX.utils.sheet_to_json(workbook.Sheets[sheet], {
      header: 1,
      defval: "",
      raw: true,
    });
    const headers = headerMap(raw[0] || []);
    if (report || (headers.ID === undefined && Object.keys(headers).some((key) => key.toLowerCase() === "character id"))) {
      if (workbook.SheetNames.length !== 1) throw new Error("Choose one original Lilith export at a time.");
      if (report && report.kingdom !== kingdom) throw new Error(`This report belongs to kingdom ${report.kingdom}. Check the kingdom field.`);
      if (report && (!report.start || !report.end || report.start > report.end)) throw new Error("Invalid date range in the Lilith filename.");
      const date = report?.end || normalizeImportDate(sheet) || normalizeImportDate(singleDate);
      if (!date) throw new Error("Enter the end date of the Lilith report.");
      if (singleDate && singleDate !== date) throw new Error(`The report ends on ${date}. Check the snapshot date.`);
      return { snapshots: [{ sheet, date, rows: lilithRows(raw) }], problems, lilith: true };
    }
    const date = normalizeImportDate(sheet) ||
      (dashboard && workbook.SheetNames.length === 1 && normalizeImportDate(singleDate));
    if (!date) {
      if (dashboard) throw new Error(`Enter a date for a single export or give sheet "${sheet}" a date such as 08_02_2026.`);
      problems.push(`Sheet "${sheet}" is not a date (use dd_mm_yyyy or yyyy-mm-dd).`);
      continue;
    }
    if (dashboard && headers.ID === undefined) throw new Error(`Sheet "${sheet}" needs an ID column.`);
    const byId = new Map();
    for (const row of raw.slice(1)) {
      const stat = toStatRow(row, headers, sheet);
      if (stat) byId.set(stat.id, stat);
    }
    if (!byId.size) {
      problems.push(`Sheet "${sheet}" has no rows with an ID, skipped.`);
      continue;
    }
    snapshots.push({ sheet, date, rows: [...byId.values()] });
  }
  return { snapshots, problems };
}

async function checkFirstPower(snapshots, kvkNumber) {
  if (snapshots.every((snap) => snap.rows.every((row) => row.power != null))) return;
  const known = new Set(await supabaseRpc("dashboard_known_power_ids", { p_kvk_number: kvkNumber }));
  const missing = new Map();
  for (const snap of snapshots) {
    for (const row of snap.rows) {
      const id = String(row.id);
      if (known.has(id)) continue;
      if (row.power == null && !missing.has(id)) missing.set(id, snap.date);
      else if (row.power != null) known.add(id);
    }
  }
  if (missing.size) {
    const examples = Array.from(missing, ([id, date]) => `${id} (${date})`).slice(0, 10);
    const remaining = missing.size > 10 ? ` and ${missing.size - 10} more` : "";
    throw new Error(`Missing Power for ${examples.join(", ")}${remaining}. Add Power to each governor’s first sheet in this KvK.`);
  }
}

function updateImportButton() {
  const dashboard = kingdomInput.value.trim() === "2247";
  document.getElementById("kvk-minimums").hidden = !dashboard;
  document.getElementById("kvk-date-label").hidden = !fileInput.files.length ||
    (!dashboard && !lilithReportInfo(fileInput.files[0]?.name));
  const ready =
    importIsAdmin &&
    !importing &&
    kingdomInput.value.trim() &&
    numberInput.validity.valid && Number(numberInput.value) > 0 &&
    fileInput.files.length > 0;
  importButton.disabled = !ready;
}

async function runImport() {
  if (!importIsAdmin || importing) return;
  if (!window.XLSX) {
    setStatus(statusElement, "The Excel reader failed to load. Reload the page.", "err");
    return;
  }

  const kingdom = kingdomInput.value.trim();
  const kvkNumber = importToInt(numberInput.value);
  let kvkName = nameInput.value.trim();
  if (!kingdom || !kvkNumber) {
    setStatus(statusElement, "Enter the kingdom and KvK number first.", "err");
    return;
  }

  importing = true;
  dashboardLink.hidden = true;
  const dashboard = kingdom === "2247";
  let retryNote = " No data was written.";
  const inputs = [kingdomInput, numberInput, nameInput, fileInput, snapshotDate];
  inputs.forEach((input) => { input.disabled = true; });
  updateImportButton();
  progressElement.value = 0;
  setStatus(statusElement, "Reading the file…");

  try {
    const file = fileInput.files[0];
    const workbook = dashboard && /\.csv$/i.test(file.name)
      ? XLSX.read((await file.text()).replace(/^\uFEFF/, ""), { type: "string", FS: ";", raw: true })
      : await readWorkbook(file);
    const { snapshots, problems, lilith } = parseWorkbook(workbook, dashboard, snapshotDate.value, file.name, kingdom);
    snapshots.sort((firstSnapshot, secondSnapshot) => firstSnapshot.date.localeCompare(secondSnapshot.date));
    if (!snapshots.length) {
      throw new Error(problems.join(" ") || "The file has no usable sheets.");
    }
    if (dashboard && !lilith) {
      setStatus(statusElement, "Checking first appearances and Power…");
      await checkFirstPower(snapshots, kvkNumber);
      if (!kvkName) {
        const context = await supabaseRpc("kvk_context", { p_kd: kingdom, p_kvk: kvkNumber });
        kvkName = context?.kvk?.name;
      }
    }

    const totalRows = snapshots.reduce((total, snapshot) => total + snapshot.rows.length, 0);

    if (lilith) {
      const { date, rows } = snapshots[0];
      const proceed = window.confirm(
        `Import ${rows.length.toLocaleString()} governors into kingdom ${kingdom}, KvK ${kvkNumber} for ${date}?\n\n` +
        "Matching governors on this date will be updated. Deads gained includes T4 and T5 deaths only.",
      );
      if (!proceed) {
        setStatus(statusElement, "Import cancelled. No data was written.");
        return;
      }
      setStatus(statusElement, `Importing the Lilith report for ${date}…`);
      // The admin RPC saves the entire report and updates the latest flags atomically.
      retryNote = " Check the snapshot before retrying the same file.";
      const result = await supabaseRpc("kvk_import_snapshot", {
        p_kingdom: kingdom, p_kvk_number: kvkNumber, p_kvk_name: kvkName,
        p_date: date, p_rows: { source: "lilith", rows: rows.map(prepareImportRow) },
      }, { auth: true });
      if (result?.rows !== totalRows) throw new Error("Could not verify the saved governor count.");
    } else {
      let sentRows = 0;
      let kvkId = null;
      let lastSnapshotId = null;
      for (const snap of snapshots) {
        for (let index = 0; index < snap.rows.length; index += ROWS_PER_REQUEST) {
          setStatus(
            statusElement,
            `Importing sheet "${snap.sheet}" (${snap.date}) — ${sentRows.toLocaleString()} / ${totalRows.toLocaleString()} rows…`,
          );
          const chunk = snap.rows.slice(index, index + ROWS_PER_REQUEST);
          retryNote = " Earlier batches may have been saved. You can retry the import.";
          const result = await supabaseRpc(
            "kvk_import_snapshot",
            {
              p_kingdom: kingdom,
              p_kvk_number: kvkNumber,
              p_kvk_name: kvkName || "KvK",
              p_date: snap.date,
              p_rows: chunk.map(prepareImportRow),
            },
            { auth: true },
          );
          kvkId = result.kvkId;
          lastSnapshotId = result.snapshotId;
          sentRows += chunk.length;
          progressElement.value = Math.round((sentRows / totalRows) * 95);
        }
      }

      setStatus(statusElement, "Finishing…");
      await supabaseRpc(
        "kvk_import_finish",
        { p_kvk_id: kvkId, p_last_snapshot_id: lastSnapshotId },
        { auth: true },
      );
    }
    progressElement.value = 100;

    const notes = problems.length ? ` Notes: ${problems.join(" ")}` : "";
    setStatus(
      statusElement,
      lilith
        ? `Imported ${totalRows.toLocaleString()} governors for ${snapshots[0].date} into KvK ${kvkNumber} of kingdom ${kingdom}. Deads gained includes T4 and T5 deaths only.`
        : `Imported ${snapshots.length} snapshot${snapshots.length === 1 ? "" : "s"} and ${totalRows.toLocaleString()} stat rows into KvK ${kvkNumber} of kingdom ${kingdom}. It is now the latest KvK.${notes}`,
      "ok",
    );
    if (dashboard) {
      dashboardLink.href = `dashboard.html?kvk=${kvkNumber}`;
      dashboardLink.textContent = `Open KvK ${kvkNumber} dashboard`;
      dashboardLink.hidden = false;
    }
    showToast("KvK imported.", "success");
  } catch (event) {
    console.error("KvK import failed:", event);
    progressElement.value = 0;
    setStatus(
      statusElement,
      event.message + retryNote,
      "err",
    );
    if (/signed out|expired|JWT/i.test(event.message)) {
      supabaseSignOut();
      await refreshAuthUi();
    }
  } finally {
    importing = false;
    inputs.forEach((input) => { input.disabled = false; });
    updateImportButton();
  }
}

[kingdomInput, numberInput, nameInput, fileInput].forEach((element) =>
  element.addEventListener("input", () => {
    dashboardLink.hidden = true;
    updateImportButton();
  }),
);
fileInput.addEventListener("change", () => {
  const report = lilithReportInfo(fileInput.files[0]?.name);
  if (report && !kingdomInput.value.trim()) kingdomInput.value = report.kingdom;
  const match = fileInput.files[0]?.name.match(/^DKP_2247_kvk\d+_(\d{4})_(\d{2})_(\d{2})\.(?:xlsx|csv)$/i);
  snapshotDate.value = report?.end || (match ? match.slice(1).join("-") : "");
  dashboardLink.hidden = true;
  updateImportButton();
});
importButton.addEventListener("click", runImport);

document.addEventListener("import-auth", () => {
  if (!importIsAdmin) setStatus(statusElement, "Choose a KvK file.");
  updateImportButton();
});
updateImportButton();


const scanDateInput = document.getElementById("scan-date");
const scanFileInput = document.getElementById("scan-file");
const scanImportButton = document.getElementById("scan-import-btn");
const scanProgress = document.getElementById("scan-progress");
const scanStatus = document.getElementById("scan-status");
const scanColumns = document.getElementById("scan-columns");
const scanExisting = document.getElementById("scan-existing");
const scanWarning = document.getElementById("scan-warning");
const SCAN_FIELDS = [
  { key: "rank", label: "Rank", type: "int", aliases: ["rank"] },
  { key: "ch", label: "CH", type: "int", aliases: ["ch", "cityhall", "cityhalllevel"] },
  { key: "domain", label: "Domain", type: "text", aliases: ["domain"] },
  { key: "clickable", label: "Clickable", type: "boolean", aliases: ["clickable"] },
  { key: "highestAcclaim", label: "Highest Acclaim", type: "int", aliases: ["highestacclaim"] },
  { key: "conductScore", label: "Conduct Score", type: "int", aliases: ["conductscore"] },
  { key: "highestPower", label: "Highest Power", type: "int", aliases: ["highestpower"] },
  { key: "troopPower", label: "Troop Power", type: "int", aliases: ["trooppower"] },
  { key: "commanderPower", label: "Commander Power", type: "int", aliases: ["commanderpower"] },
  { key: "technologyPower", label: "Technology Power", type: "int", aliases: ["technologypower"] },
  { key: "buildingPower", label: "Building Power", type: "int", aliases: ["buildingpower"] },
  { key: "battlesWon", label: "Battles Won", type: "int", aliases: ["battleswon"] },
  { key: "battlesLost", label: "Battles Lost", type: "int", aliases: ["battleslost"] },
  { key: "healedTroops", label: "Healed Troops", type: "int", aliases: ["healedtroops", "healed"] },
  { key: "totalKills", label: "Total Kills", type: "int", aliases: ["totalkills"] },
  { key: "allianceTag", label: "Alliance-Tag", type: "text", aliases: ["alliancetag", "tag"] },
  { key: "timesAutarch", label: "Times Autarch", type: "int", aliases: ["timesautarch"] },
  { key: "kvksPlayed", label: "KvKs Played", type: "int", aliases: ["kvksplayed"] },
  { key: "mostKillsInOneKvk", label: "Most Kills In One KvK", type: "int", aliases: ["mostkillsinonekvk"] },
  { key: "mostDeadsInOneKvk", label: "Most Deads In One KvK", type: "int", aliases: ["mostdeadsinonekvk"] },
  { key: "mostHealedInOneKvk", label: "Most Healed In One KvK", type: "int", aliases: ["mosthealedinonekvk"] },
  { key: "civilization", label: "Civilisation", type: "text", aliases: ["civilization", "civilisation"] },
  { key: "id", label: "Governor ID", type: "int", required: true,
    aliases: ["governorid", "id", "characterid", "playerid", "userid", "govid"] },
  { key: "name", label: "Name", type: "text", required: true,
    aliases: ["name", "username", "governorname", "playername", "govname"] },
  { key: "power", label: "Power", type: "int", required: true,
    aliases: ["power", "currentpower"] },
  { key: "killPoints", label: "Kill Points", type: "int", required: true,
    aliases: ["killpoints", "totalkillpoints", "kp", "killpoint"] },
  { key: "deaths", label: "Deaths", type: "int",
    aliases: ["deaths", "deads", "dead", "totaldeaths", "deadtroops"] },
  { key: "t1", label: "T1", type: "int", aliases: ["t1", "t1kills", "tier1kills", "tier1", "killst1"] },
  { key: "t2", label: "T2", type: "int", aliases: ["t2", "t2kills", "tier2kills", "tier2", "killst2"] },
  { key: "t3", label: "T3", type: "int", aliases: ["t3", "t3kills", "tier3kills", "tier3", "killst3"] },
  { key: "t4", label: "T4", type: "int", aliases: ["t4", "t4kills", "tier4kills", "tier4", "killst4"] },
  { key: "t5", label: "T5", type: "int", aliases: ["t5", "t5kills", "tier5kills", "tier5", "killst5"] },
  { key: "rangedPoints", label: "Ranged Points", type: "int",
    aliases: ["rangedpoints", "ranged", "rangedkillpoints"] },
  { key: "rssGathered", label: "RSS Gathered", type: "int",
    aliases: ["rssgathered", "resourcesgathered", "resourcegathered", "gathered"] },
  { key: "rssAssistance", label: "RSS Assistance", type: "int",
    aliases: ["resourcesgiven", "rssassistance", "rssassist", "resourceassistance", "resourcesassistance", "assistance"] },
  { key: "helps", label: "Helps", type: "int",
    aliases: ["helps", "alliancehelps", "allyhelps", "helpscount"] },
  { key: "alliance", label: "Alliance", type: "text",
    aliases: ["alliance", "alliancename"] },
  { key: "acclaim", label: "Acclaim", type: "int", aliases: ["acclaim", "acclaimpoints"] },
  { key: "kingdom", label: "Kingdom", type: "int", aliases: ["kingdom", "kd", "kingdomid"] },
];

let scanRows = [];
let latestScan = null;
let scanImporting = false;

const normalizeHeader = (header) => String(header ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

function matchScanColumns(headerRow) {
  const normalized = headerRow.map(normalizeHeader);
  const columns = {};
  const used = new Set();
  for (const field of SCAN_FIELDS) {
    const index = normalized.findIndex((header, candidateIndex) => !used.has(candidateIndex) && field.aliases.includes(header));
    if (index >= 0) {
      columns[field.key] = index;
      used.add(index);
    }
  }
  return {
    columns,
    missing: SCAN_FIELDS.filter((scanField) => columns[scanField.key] === undefined),
    unused: headerRow.filter((header, index) => !used.has(index) && String(header ?? "").trim() !== ""),
  };
}

function scanValue(value, field, rowNumber) {
  const raw = importToText(value, null);
  if (raw === null) return null;
  if (field.type === "text") return raw;
  if (field.type === "boolean") {
    if (/^(true|yes|1)$/i.test(raw)) return true;
    if (/^(false|no|0)$/i.test(raw)) return false;
  } else if (/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw)) {
    const n = Number(raw.replaceAll(",", ""));
    if (Number.isSafeInteger(n) && (field.key !== "ch" || (n >= 1 && n <= 25))) return n;
  }
  throw new Error(`Invalid ${field.label} on Governors row ${rowNumber}.`);
}

function parseScanSheet(workbook) {
  const sheet = workbook.Sheets.Governors;
  if (!sheet) throw new Error('The worksheet must be named exactly "Governors".');
  const raw = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: true });
  const match = matchScanColumns(raw[0] || []);
  const byId = new Map();
  for (let i = 1; i < raw.length; i++) {
    const row = raw[i];
    if (!row.some(value => importToText(value))) continue;
    const out = {};
    for (const field of SCAN_FIELDS) {
      const col = match.columns[field.key];
      if (col === undefined) continue;
      out[field.key] = scanValue(row[col], field, i + 1);
    }
    if (match.columns.id === undefined) continue;
    if (!out.id) throw new Error(`Missing Governor ID on Governors row ${i + 1}.`);
    if (byId.has(out.id)) throw new Error(`Duplicate Governor ID ${out.id} on Governors row ${i + 1}.`);
    byId.set(out.id, out);
  }
  return { rows: [...byId.values()], match };
}

function describeScan(match, count) {
  const found = SCAN_FIELDS.filter((scanField) => match.columns[scanField.key] !== undefined).map((scanField) => scanField.label);
  const lines = [`${count.toLocaleString()} players found. Columns used: ${found.join(", ") || "none"}.`];
  const missingRequired = match.missing.filter((field) => field.required).map((field) => field.label);
  if (missingRequired.length) lines.push(`Required columns missing: ${missingRequired.join(", ")}.`);
  lines.push("Omitted columns keep saved values. Blank cells clear the corresponding stats, including CH.");
  if (match.unused.length) lines.push(`Ignored columns: ${match.unused.join(", ")}.`);
  return lines.join(" ");
}

function updateScanButton() {
  scanImportButton.disabled = !(
    importIsAdmin &&
    !scanImporting &&
    scanRows.length > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(scanDateInput.value)
  );
}

function updateScanWarning() {
  const smaller =
    latestScan &&
    scanRows.length > 0 &&
    scanDateInput.value >= latestScan.date &&
    scanRows.length < latestScan.rows * 0.5;
  setStatus(
    scanWarning,
    smaller
      ? `Warning: this scan has ${scanRows.length.toLocaleString()} players but the newest scan on the site (${latestScan.date}) has ${latestScan.rows.toLocaleString()}. Once imported, the Player Card will only know the players in this smaller scan.`
      : "",
    smaller ? "err" : "",
  );
}

async function showExistingScans() {
  try {
    const scans = await supabaseRpc("scan_overview");
    latestScan = scans[0] || null;
    updateScanWarning();
    scanExisting.textContent = scans.length
      ? "Scans on the site: " +
        scans
          .map((scan, index) => `${scan.date} (${scan.rows} players)${index === 0 ? " — shown on the Player Card" : ""}`)
          .join("; ")
      : "No scans on the site yet.";
  } catch {
    scanExisting.textContent = "";
  }
}

scanFileInput.addEventListener("change", async () => {
  const file = scanFileInput.files[0];
  scanRows = [];
  setStatus(scanStatus, "Choose a scan file.");
  scanColumns.textContent = "";
  updateScanWarning();
  updateScanButton();
  if (!file) return;
  if (!window.XLSX) {
    setStatus(scanStatus, "The Excel reader failed to load. Reload the page.", "err");
    return;
  }
  try {
    setStatus(scanStatus, "Reading the file…");
    const workbook = await readWorkbook(file);
    if (scanFileInput.files[0] !== file) return;
    const { rows, match } = parseScanSheet(workbook);
    const blocked = match.missing.some((field) => field.required);
    scanColumns.textContent = describeScan(match, rows.length);
    if (blocked || !rows.length) {
      setStatus(
        scanStatus,
        blocked
          ? "Some required columns were not recognised, so this file cannot be imported."
          : "No rows with a Governor ID were found.",
        "err",
      );
      return;
    }
    const fileDate = file.name.match(/_(\d{4})(\d{2})(\d{2})_\d{4}\.xlsx$/i);
    if (fileDate) {
      const date = normalizeImportDate(`${fileDate[1]}-${fileDate[2]}-${fileDate[3]}`);
      if (date) scanDateInput.value = date;
    }
    scanRows = rows;
    updateScanWarning();
    setStatus(scanStatus, "Ready to import.");
  } catch (event) {
    if (scanFileInput.files[0] !== file) return;
    console.error("Scan file:", event);
    setStatus(scanStatus, "Could not read the file: " + event.message, "err");
  }
  updateScanButton();
});

async function runScanImport() {
  if (!importIsAdmin || scanImporting || !scanRows.length) return;
  const date = scanDateInput.value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    setStatus(scanStatus, "Choose the scan date first.", "err");
    return;
  }

  scanImporting = true;
  const rows = scanRows;
  scanFileInput.disabled = true;
  scanDateInput.disabled = true;
  updateScanButton();
  scanProgress.value = 0;
  try {
    // Each batch includes only the scan values supplied for each governor.
    const batchSize = 5000;
    let sent = 0;
    for (let index = 0; index < rows.length; index += batchSize) {
      setStatus(scanStatus, `Importing… ${sent.toLocaleString()} / ${rows.length.toLocaleString()} players`);
      const chunk = rows.slice(index, index + batchSize);
      const result = await supabaseRpc("scan_import", { p_date: date, p_rows: chunk.map(prepareImportRow) }, { auth: true });
      if (result?.rows !== chunk.length) throw new Error("Could not verify the saved governor count.");
      sent += chunk.length;
      scanProgress.value = Math.round((sent / rows.length) * 100);
    }
    setStatus(
      scanStatus,
      `Imported ${rows.length.toLocaleString()} players for ${date}. The newest scan date is the one the Player Card shows.`,
      "ok",
    );
    showToast("Scan imported.", "success");
    showExistingScans();
  } catch (event) {
    console.error("Scan import failed:", event);
    scanProgress.value = 0;
    setStatus(scanStatus, "Import failed: " + event.message + " You can retry the same file.", "err");
    if (/signed out|expired|JWT/i.test(event.message)) {
      supabaseSignOut();
      await refreshAuthUi();
    }
  } finally {
    scanImporting = false;
    scanFileInput.disabled = false;
    scanDateInput.disabled = false;
    updateScanButton();
  }
}

scanDateInput.value = todayIso();
scanDateInput.addEventListener("input", () => {
  updateScanWarning();
  updateScanButton();
});
scanImportButton.addEventListener("click", runScanImport);
document.addEventListener("import-auth", updateScanButton);
setStatus(scanStatus, "Choose a scan file.");
showExistingScans();
updateScanButton();

export {};
