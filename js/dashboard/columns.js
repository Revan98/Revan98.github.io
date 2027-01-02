import { hasKvkAcclaim } from "../shared/kvkFeatures.js";
import { formatSignedNumber, escapeHtml, toNumberOrZero, formatNumber, formatPercent } from "../shared/common.js";
import { kvkContext } from "../data/queries.js";

function renderMetricStack(baseValue, sumValue, formatter) {
  const base = formatter(baseValue);
  const formattedSum = formatter(sumValue);
  return `
    <div class="metric-stack">
      <div class="metric-base">${formattedSum}</div>
      <div class="metric-rollup">${base}</div>
    </div>
  `;
}

function renderTroopDiffStack(t4Diff, t5Diff) {
  const t4 = Number(t4Diff) || 0;
  const t5 = Number(t5Diff) || 0;
  return `
    <div class="troop-diff-stack">
      <div class="${t4 >= 0 ? "diff-positive" : "diff-negative"}">
        <span class="troop-diff-label">T4</span>${formatSignedNumber(t4)}
      </div>
      <div class="${t5 >= 0 ? "diff-positive" : "diff-negative"}">
        <span class="troop-diff-label">T5</span>${formatSignedNumber(t5)}
      </div>
    </div>
  `;
}

function renderDeadsPowerDiffStack(deadsDiff, powerDiff) {
  const deads = Number(deadsDiff) || 0;
  const power = Number(powerDiff) || 0;
  return `
    <div class="troop-diff-stack">
      <div class="${deads >= 0 ? "diff-positive" : "diff-negative"}">
        <span class="troop-diff-label">Dead</span>${formatSignedNumber(deads)}
      </div>
      <div class="${power >= 0 ? "diff-positive" : "diff-negative"}">
        <span class="troop-diff-label">Pwr</span>${powerDiff == null ? "—" : formatSignedNumber(power)}
      </div>
    </div>
  `;
}

function renderGovernor(row) {
  const name = escapeHtml(row.name);
  if (!row.id) {
    return `<div class="gov-name-stack"><div class="gov-name-value">${name}</div></div>`;
  }
  const id = escapeHtml(row.id);
  return (
    `<div class="gov-name-stack">` +
    `<button type="button" class="gov-name-value gov-name-link" title="View governor history" aria-label="View history for ${name}">${name}</button>` +
    `<button type="button" class="gov-id" title="Copy governor ID" aria-label="Copy governor ID ${id}"><span class="gov-id-text">${id}</span>` +
    `<i class="fa-regular fa-copy gov-id-copy-icon" aria-hidden="true"></i></button>` +
    `</div>`
  );
}

const TOOLTIP_FARMS = "with farms\nwithout farms";

export function createDashboardColumns(getHasSums) {
function sumMetricColumn({ headerName, field, sumField, format, colId: columnId, sort }) {
  return {
    colId: columnId ?? field,
    headerName,
    cellClass: "metric-stack-cell",
    sort,
    valueGetter: (params) => toNumberOrZero(getHasSums() ? params.data[sumField] : params.data[field]),
    tooltipValueGetter: () => (getHasSums() ? TOOLTIP_FARMS : null),
    cellRenderer: (params) => {
      const row = params.data;
      return getHasSums()
        ? renderMetricStack(row[field], row[sumField], format)
        : `<div class="metric-stack"><div class="metric-base">${format(row[field])}</div></div>`;
    },
  };
}

const noQuickFilter = () => "";

const COLUMNS = [
  {
    colId: "rank",
    headerName: "#",
    width: 55,
    pinned: "left",
    sortable: false,
    cellClass: "row-num",
    valueGetter: (params) => (params.node ? params.node.rowIndex + 1 : ""),
    getQuickFilterText: noQuickFilter,
  },
  {
    colId: "name",
    headerName: "Governor",
    width: 190,
    pinned: "left",
    cellClass: "gov-cell",
    valueGetter: (params) => params.data.name ?? "",
    cellRenderer: (params) => renderGovernor(params.data),
    tooltipValueGetter: (params) =>
      params.data?.id ? "View governor history\nCopy governor ID" : null,
    getQuickFilterText: (params) => `${params.data.name ?? ""} ${params.data.id ?? ""}`,
  },
  {
    colId: "killPointsDiff",
    headerName: "Killpoints",
    valueGetter: (params) => toNumberOrZero(params.data.killPointsDiff),
    cellRenderer: (params) => {
      const row = params.data;
      const cssClass = toNumberOrZero(row.killPointsDiff) >= 0 ? "diff-positive" : "diff-negative";
      return `<span class="${cssClass}">${formatSignedNumber(row.killPointsDiff)}</span>`;
    },
  },
  {
    colId: "t4t5",
    headerName: "T4 / T5",
    cellClass: "metric-stack-cell",
    valueGetter: (params) => toNumberOrZero(params.data.t4Diff) + toNumberOrZero(params.data.t5Diff),
    cellRenderer: (params) => renderTroopDiffStack(params.data.t4Diff, params.data.t5Diff),
  },
  {
    colId: "deadsPower",
    headerName: "Deads / Power",
    cellClass: "metric-stack-cell",
    valueGetter: (params) => toNumberOrZero(params.data.deadsDiff),
    cellRenderer: (params) =>
      renderDeadsPowerDiffStack(params.data.deadsDiff, params.data.powerDiff),
  },
  {
    colId: "acclaim",
    headerName: "Acclaim",
    valueGetter: (params) => params.data.acclaim == null ? null : Number(params.data.acclaim),
    cellRenderer: (params) => params.data.acclaim == null ? "—" : formatNumber(params.data.acclaim),
  },
  {
    colId: "healed",
    headerName: "Healed",
    valueGetter: (params) => params.data.healed == null ? null : Number(params.data.healed),
    cellRenderer: (params) => params.data.healed == null ? "—" : formatNumber(params.data.healed),
  },
  sumMetricColumn({
    headerName: "Min DKP",
    field: "minDkp",
    sumField: "sumMinDkp",
    format: formatNumber,
  }),
  sumMetricColumn({
    headerName: "DKP",
    field: "dkp",
    sumField: "sumDkp",
    format: formatNumber,
    colId: "dkp",
    sort: "desc",
  }),
  sumMetricColumn({
    headerName: "DKP %",
    field: "dkpPercent",
    sumField: "sumDkpPercent",
    format: formatPercent,
  }),
].map((columnDefinition) =>
  columnDefinition.pinned
    ? columnDefinition
    : { flex: 1, minWidth: 130, getQuickFilterText: noQuickFilter, ...columnDefinition },
);

const visibleColumns = () => COLUMNS.filter(column => (column.colId !== "healed" || kvkContext.showHealed) && (column.colId !== "acclaim" || hasKvkAcclaim(kvkContext.kvkNumber)));


return { COLUMNS, visibleColumns };
}
export { renderMetricStack, renderTroopDiffStack, renderDeadsPowerDiffStack, renderGovernor };
