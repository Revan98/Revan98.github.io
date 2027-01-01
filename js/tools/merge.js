// merge
import "../shared/common.js";
import "../data/config.js";
import "../data/client.js";
import "../shared/tables.js";
import "../shared/exports.js";
import { escapeHtml, showToast } from "../shared/common.js";
import { objectsToRows, createSiteTable, destroySiteTable } from "../shared/tables.js";
import { supabaseSelectAll } from "../data/client.js";
import { exportToXlsx, exportToCsv, exportToJson } from "../shared/exports.js";

let baseRows = [];
let sourceRows = [];
let mergedResults = null;
let fileSelection = 0;

const fileInput = document.getElementById("file1");
const selectors = document.getElementById("columnSelectors");
const idSelect = document.getElementById("idColumn");
const sourceIdSelect = document.getElementById("sourceIdColumn");
const mergeSelect = document.getElementById("mergeColumn");
const mergeButton = document.getElementById("mergeBtn");
const retryButton = document.getElementById("retrySource");
const progressElement = document.getElementById("progress");
const resultsInfo = document.getElementById("merge-results-info");
const initialMessage = resultsInfo.textContent;

function setExportEnabled(enabled) {
  ["export-xlsx", "export-csv", "export-json"].forEach((id) => {
    document.getElementById(id).disabled = !enabled;
  });
}

setExportEnabled(false);

function diffRender(value, type) {
  if (type !== "display" || value === null || value === undefined || value === "")
    return value ?? "";
  const cssClass = Number(value) >= 0 ? "diff-positive" : "diff-negative";
  return `<span class="${cssClass}">${escapeHtml(value)}</span>`;
}

function renderResultsTable(rows) {
  const gridDiv = document.querySelector("#myGrid");
  gridDiv.style.display = "block";
  const { keys, data } = objectsToRows(rows);
  createSiteTable(gridDiv, {
    columns: keys.map((key) => ({
      title: key,
      render: key.endsWith("Diff") ? diffRender : undefined,
    })),
    data,
  });
}

function fillSelect(selectElement, columns) {
  selectElement.replaceChildren();
  columns.forEach((column) => {
    const option = document.createElement("option");
    option.value = column;
    option.textContent = column;
    selectElement.appendChild(option);
  });
}

async function readExcel(file) {
  if (!file) throw new Error("No file provided");
  const arrBuf = await file.arrayBuffer();
  const workbook = XLSX.read(arrBuf, { type: "array" });
  const firstSheet = workbook.SheetNames[0];
  const sheet = workbook.Sheets[firstSheet];
  const json = XLSX.utils.sheet_to_json(sheet, { defval: null });

  return json.map((row) => {
    const normalized = {};
    Object.keys(row).forEach((columnKey) => {
      const key = String(columnKey).trim().toLowerCase();
      const value = row[columnKey];
      if (["character id", "id"].includes(key)) normalized.ID = value;
      else if (["username", "name"].includes(key)) normalized.Name = value;
      else if (["current power", "power"].includes(key)) normalized.Power = value;
      else if (["total kill points", "killpoints", "kills"].includes(key))
        normalized.Killpoints = value;
      else if (["deaths", "deads"].includes(key)) normalized.Deads = value;
      else if (["t4", "t4 kills", "tier 4 kills"].includes(key))
        normalized["T4 Kills"] = value;
      else if (["t5", "t5 kills", "tier 5 kills"].includes(key))
        normalized["T5 Kills"] = value;
      else if (["ch", "city hall", "cityhall", "city hall level"].includes(key))
        normalized.CH = value;
      else normalized[key] = value;
    });
    return normalized;
  });
}

function clearResults() {
  setExportEnabled(false);
  mergedResults = null;
  progressElement.value = 0;
  const grid = document.getElementById("myGrid");
  destroySiteTable(grid);
  grid.style.display = "none";
}

async function handleFile() {
  const selection = ++fileSelection;
  clearResults();
  baseRows = [];
  sourceRows = [];
  mergeButton.disabled = true;
  selectors.hidden = true;
  retryButton.hidden = true;
  resultsInfo.textContent = initialMessage;

  const file = fileInput.files[0];
  if (!file) return;
  if (!/\.xlsx$/i.test(file.name)) {
    resultsInfo.textContent = "Please select an .xlsx file.";
    return;
  }

  resultsInfo.textContent = "Reading the Excel file…";
  try {
    const rows = await readExcel(file);
    if (selection !== fileSelection) return;
    if (!rows.length) {
      resultsInfo.textContent = "The first worksheet has no data rows.";
      return;
    }
    baseRows = rows;
  } catch (error) {
    if (selection !== fileSelection) return;
    resultsInfo.textContent = `Could not read the Excel file. ${error.message}`;
    return;
  }

  fillSelect(idSelect, Object.keys(baseRows[0]));
  if (Object.hasOwn(baseRows[0], "ID")) idSelect.value = "ID";
  await loadSource();
}

async function loadSource() {
  const selection = fileSelection;
  retryButton.hidden = true;
  resultsInfo.textContent = "Loading ch_levels from Supabase…";

  try {
    // Keep page boundaries stable by ordering on the table's primary key.
    const rows = await supabaseSelectAll("ch_levels", "select=*&order=ID.asc");
    if (selection !== fileSelection) return;
    if (!rows.length) {
      resultsInfo.textContent = "No rows are visible in ch_levels. Check the table data and read permissions.";
      retryButton.hidden = false;
      return;
    }
    sourceRows = rows;
  } catch (error) {
    if (selection !== fileSelection) return;
    resultsInfo.textContent = `Could not load ch_levels. ${error.message}`;
    retryButton.hidden = false;
    return;
  }

  const columns = Object.keys(sourceRows[0]);
  fillSelect(sourceIdSelect, columns);
  fillSelect(mergeSelect, columns);
  if (columns.includes("ID")) sourceIdSelect.value = "ID";
  if (columns.includes("CH")) mergeSelect.value = "CH";
  selectors.hidden = false;
  mergeButton.disabled = false;
  showRowCounts();
}

function showRowCounts() {
  resultsInfo.textContent = `Loaded ${baseRows.length} rows from Excel and ${sourceRows.length} from ch_levels.`;
}

function doMerge() {
  mergeButton.disabled = true;
  try {
    const idColumn = idSelect.value;
    const sourceIdColumn = sourceIdSelect.value;
    const mergeColumn = mergeSelect.value;

    if (!idColumn || !sourceIdColumn || !mergeColumn)
      return showToast("Please select columns first.");

    progressElement.value = 10;

    const keyOf = (value) => (value == null ? "" : String(value).trim());
    const map = new Map();
    for (const row of sourceRows) {
      const id = keyOf(row[sourceIdColumn]);
      if (!id) continue;
      map.set(id, row[mergeColumn]);
    }

    progressElement.value = 40;

    let matched = 0;
    mergedResults = baseRows.map((row) => {
      const id = keyOf(row[idColumn]);
      if (map.has(id)) {
        matched++;
        return { ...row, [mergeColumn]: map.get(id) };
      }
      // Include the column even when the first row is unmatched so CSV keeps it.
      return Object.hasOwn(row, mergeColumn) ? row : { ...row, [mergeColumn]: null };
    });

    progressElement.value = 80;
    renderResultsTable(mergedResults);

    progressElement.value = 100;
    resultsInfo.textContent = `Matched ${matched} of ${baseRows.length} Excel rows using "${idColumn}" and ch_levels.${sourceIdColumn}. Merged "${mergeColumn}".`;
    setExportEnabled(true);
  } finally {
    mergeButton.disabled = false;
  }
}

fileInput.addEventListener("change", handleFile);
retryButton.addEventListener("click", loadSource);
selectors.addEventListener("change", () => {
  clearResults();
  showRowCounts();
});
mergeButton.addEventListener("click", doMerge);
document
  .getElementById("export-xlsx")
  .addEventListener("click", () => exportToXlsx(mergedResults, "merge"));

document
  .getElementById("export-csv")
  .addEventListener("click", () => exportToCsv(mergedResults, "merge"));

document
  .getElementById("export-json")
  .addEventListener("click", () => exportToJson(mergedResults, "merge"));

export {};
