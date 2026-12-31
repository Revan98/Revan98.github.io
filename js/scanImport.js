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
  { key: "healedTroops", label: "Healed Troops", type: "int", aliases: ["healedtroops"] },
  { key: "totalKills", label: "Total Kills", type: "int", aliases: ["totalkills"] },
  { key: "allianceTag", label: "Alliance-Tag", type: "text", aliases: ["alliancetag", "tag"] },
  { key: "timesAutarch", label: "Times Autarch", type: "int", aliases: ["timesautarch"] },
  { key: "kvksPlayed", label: "KvKs Played", type: "int", aliases: ["kvksplayed"] },
  { key: "mostKillsInOneKvk", label: "Most Kills In One KvK", type: "int", aliases: ["mostkillsinonekvk"] },
  { key: "mostDeadsInOneKvk", label: "Most Deads In One KvK", type: "int", aliases: ["mostdeadsinonekvk"] },
  { key: "mostHealedInOneKvk", label: "Most Healed In One KvK", type: "int", aliases: ["mosthealedinonekvk"] },
  { key: "civilization", label: "Civilization", type: "text", aliases: ["civilization"] },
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
      if (col !== undefined) out[field.key] = scanValue(row[col], field, i + 1);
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
  const missingOptional = match.missing.filter((field) => !field.required).map((field) => field.label);
  if (missingRequired.length) lines.push(`Required columns missing: ${missingRequired.join(", ")}.`);
  if (missingOptional.length) lines.push(`Not in the file (saved as empty): ${missingOptional.join(", ")}.`);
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
    // A complete deep scan is committed together with its name and CH updates.
    const batchSize = 5000;
    let sent = 0;
    for (let index = 0; index < rows.length; index += batchSize) {
      setStatus(scanStatus, `Importing… ${sent.toLocaleString()} / ${rows.length.toLocaleString()} players`);
      const chunk = rows.slice(index, index + batchSize);
      const result = await supabaseRpc("scan_import", { p_date: date, p_rows: chunk }, { auth: true });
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
    setStatus(scanStatus, "Import failed: " + event.message + " (Running the import again replaces what was sent.)", "err");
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
