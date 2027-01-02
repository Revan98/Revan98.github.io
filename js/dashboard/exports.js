import { csvSafeCell, loadVendor, showToast } from "../shared/common.js";
import { kvkContext } from "../data/queries.js";

export function createDashboardExporter(getState) {
function formatCsvPercent(value) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? String(numericValue).replace(".", ",") : "";
}

function getExportFileName() {
  const kingdomId = kvkContext.kd;
  const kvkPart = kvkContext.kvkNumber ? `_kvk${kvkContext.kvkNumber}` : "";
  const lastSnapshot =
    kvkContext.snapshotDates[kvkContext.snapshotDates.length - 1] || "export";
  return `DKP_${kingdomId}${kvkPart}_${String(lastSnapshot).replaceAll("-", "_")}.csv`;
}

const EXPORT_COLUMNS = [
  ["ID", "id"],
  ["Name", "name"],
  ["KP gained", "killPointsDiff"],
  ["T4 gained", "t4Diff"],
  ["T5 gained", "t5Diff"],
  ["Deads gained", "deadsDiff"],
  ["Acclaim", "acclaim"],
  ["Healed", "healed"],
  ["Min DKP", "minDkp"],
  ["DKP", "dkp"],
  ["DKP%", "dkpPercent", true],
  ["Sum Min DKP", "sumMinDkp"],
  ["Sum DKP", "sumDkp"],
  ["Sum DKP%", "sumDkpPercent", true],
  ["Vacation", "vacation"],
  ["Status", "status"],
  ["Power diff", "powerDiff"],
].map(([title, data, isPercent]) => ({ title, data, isPercent: !!isPercent }));

const SUM_FIELDS = new Set(["sumMinDkp", "sumDkp", "sumDkpPercent"]);
const exportColumns = () =>
  EXPORT_COLUMNS.filter(({ data }) =>
    (data !== "healed" || kvkContext.showHealed) &&
    (getState().scoringEnabled || !Object.hasOwn(getState().PENDING_SCORES, data)) && (getState().hasSums || !SUM_FIELDS.has(data)));
const exportFilename = () => getExportFileName().replace(/\.csv$/, "");

function getRowsInGridOrder() {
  const rows = [...getState().allRows];
  const sorts = getState().gridApi
    .getColumnState()
    .filter((column) => column.sort)
    .sort((firstColumn, secondColumn) => firstColumn.sortIndex - secondColumn.sortIndex)
    .map((column) => ({
      dir: column.sort === "desc" ? -1 : 1,
      get: getState().COLUMNS.find((sourceColumn) => sourceColumn.colId === column.colId).valueGetter,
    }));
  if (!sorts.length) return rows;
  return rows.sort((firstRow, secondRow) => {
    for (const { dir: direction, get: getSortValue } of sorts) {
      const firstValue = getSortValue({ data: firstRow });
      const secondValue = getSortValue({ data: secondRow });
      const diff =
        typeof firstValue === "number" && typeof secondValue === "number"
          ? firstValue - secondValue
          : String(firstValue ?? "").localeCompare(String(secondValue ?? ""));
      if (diff) return diff * direction;
    }
    return 0;
  });
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const downloadLink = document.createElement("a");
  downloadLink.href = url;
  downloadLink.download = filename;
  document.body.appendChild(downloadLink);
  downloadLink.click();
  downloadLink.remove();
  URL.revokeObjectURL(url);
}

async function exportDashboard(button, writeFile) {
  const label = button.innerHTML;
  button.disabled = true;
  button.textContent = "Exporting…";
  try {
    await writeFile(getRowsInGridOrder());
  } catch (error) {
    showToast(error.message || "Could not export the dashboard.", "error");
  } finally {
    button.innerHTML = label;
    button.disabled = false;
  }
}

function exportCsv(rows) {
  const columns = exportColumns();
  const quote = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const lines = [
    columns.map((column) => quote(column.title)).join(";"),
    ...rows.map((row) =>
      columns
        .map((column) =>
          quote(
            csvSafeCell(
              column.isPercent ? formatCsvPercent(row[column.data]) : row[column.data],
            ),
          ),
        )
        .join(";"),
    ),
  ];
  saveBlob(
    new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" }),
    `${exportFilename()}.csv`,
  );
}

async function exportExcel(rows) {
  await loadVendor("xlsx");
  const columns = exportColumns();
  const rowsAsArrays = [
    columns.map((column) => column.title),
    ...rows.map((row) => columns.map((column) => row[column.data] ?? null)),
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rowsAsArrays), "DKP");
  XLSX.writeFile(workbook, `${exportFilename()}.xlsx`, { compression: true });
}


return { exportDashboard, exportCsv, exportExcel };
}
