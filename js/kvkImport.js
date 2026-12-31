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

function rowValue(row, headers, columnName, fallback = 0) {
  const index = headers[columnName];
  return index === undefined ? fallback : row[index];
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
  const raw = importToText(rowValue(row, headers, name, null), null);
  if (raw === null) return null;
  const value = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw)
    ? Number(raw.replaceAll(",", "")) : NaN;
  if (!Number.isSafeInteger(value) || (name === "Power" && value < 0)) {
    const where = sheet ? ` on sheet "${sheet}"` : "";
    throw new Error(`Invalid ${name} for ID ${id}${where}.`);
  }
  return value;
}

function toStatRow(row, headers) {
  const id = importToInt(rowValue(row, headers, "ID"));
  if (!id) return null;
  const minDkp = rowValue(row, headers, "Min DKP");
  const dkp = rowValue(row, headers, "DKP");
  const dkpPercent = rowValue(row, headers, "DKP%");
  return {
    id,
    name: importToText(rowValue(row, headers, "Name", ""), ""),
    power: importToInt(rowValue(row, headers, "Power")),
    kp: importToInt(rowValue(row, headers, "Killpoints")),
    t4: importToInt(rowValue(row, headers, "T4 Kills")),
    t5: importToInt(rowValue(row, headers, "T5 Kills")),
    deads: importToInt(rowValue(row, headers, "Deads")),
    powerDiff: optionalStat(row, headers, "Power diff", id),
    kpDiff: importToInt(rowValue(row, headers, "KP gained")),
    t4Diff: importToInt(rowValue(row, headers, "T4 gained")),
    t5Diff: importToInt(rowValue(row, headers, "T5 gained")),
    deadsDiff: importToInt(rowValue(row, headers, "Deads gained")),
    minDkp: importToInt(minDkp),
    dkp: importToInt(dkp),
    dkpPercent: importToFloat(dkpPercent),
    sumMinDkp: importToInt(rowValue(row, headers, "Sum Min DKP", minDkp)),
    sumDkp: importToInt(rowValue(row, headers, "Sum DKP", dkp)),
    sumDkpPercent: importToFloat(rowValue(row, headers, "Sum DKP%", dkpPercent)),
    vacation: importToText(rowValue(row, headers, "Vacation", "NO"), "NO"),
    status: importToText(rowValue(row, headers, "Status", "OK"), "OK"),
    acclaim: optionalStat(row, headers, "Acclaim", id),
    healed: optionalStat(row, headers, "Healed", id),
  };
}

// Dashboard exports omit the lifetime totals. A blank is not a recorded zero.
function dashboardStatRow(row, headers, sheet) {
  const cell = (name) => importToText(rowValue(row, headers, name, null), null);
  const id = importToInt(cell("ID"));
  if (!id) return null;
  const integer = (name) => optionalStat(row, headers, name, id, sheet);
  const ratio = (name) => {
    const raw = cell(name);
    if (raw === null) return null;
    const value = Number(raw.replace(",", ".").replace(/%$/, ""));
    if (!Number.isFinite(value)) return null;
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
      const cell = importToText(raw[i][index]);
      if (!cell && !required.has(key)) continue;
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
      const stat = dashboard ? dashboardStatRow(row, headers, sheet) : toStatRow(row, headers);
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
  if (snapshots.every((snap) => snap.rows.every((row) => row.power !== null))) return;
  const known = new Set(await supabaseRpc("dashboard_known_power_ids", { p_kvk_number: kvkNumber }));
  const missing = new Map();
  for (const snap of snapshots) {
    for (const row of snap.rows) {
      const id = String(row.id);
      if (known.has(id)) continue;
      if (row.power === null && !missing.has(id)) missing.set(id, snap.date);
      else if (row.power !== null) known.add(id);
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
        p_date: date, p_rows: { source: "lilith", rows },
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
              p_rows: chunk,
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
