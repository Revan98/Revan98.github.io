import { hasKvkAcclaim } from "../shared/kvkFeatures.js";
import { createDashboardColumns, renderMetricStack, renderTroopDiffStack, renderDeadsPowerDiffStack, renderGovernor } from "./columns.js";
import { createDashboardExporter } from "./exports.js";
// dashboard
import "../shared/common.js";
import "../shared/tables.js";
import "../data/config.js";
import "../data/client.js";
import "../data/queries.js";
import "./calculations.js";
import "../game/reference.js";
import "../shared/governorCards.js";
import "../equipment/rendering.js";
import "./governorModal.js";
import "../timeline/calculations.js";
import "../timeline/rendering.js";
import "../timeline/templates.js";
import "../timeline/editor.js";
import "./settings.js";
import { kvkContext, readSelection, loadKvkContext, loadImportedScores } from "../data/queries.js";
import { formatSignedNumber, escapeHtml, toNumberOrZero, formatNumber, formatPercent, showToast, csvSafeCell, loadVendor, copyText } from "../shared/common.js";
import { kvkHasSums } from "../data/client.js";
import { createSiteTheme } from "../shared/tables.js";
import { openGovernorModal } from "./governorModal.js";
import { dashboardSettings } from "./settings.js";
import { createTableTour } from "./tableTour.js";
import { loadDashboardInputs, scoreDashboardRows } from "./calculations.js";
import { initTimeline } from "../timeline/rendering.js";

let hasSums = true;
let scoringEnabled = false;
const PENDING_SCORES = {
  minDkp: 0, dkp: 0, dkpPercent: 0,
  sumMinDkp: 0, sumDkp: 0, sumDkpPercent: 0,
};
let gridApi = null;
let allRows = [];
let dashboardInputs = [];

const { COLUMNS, visibleColumns } = createDashboardColumns(() => hasSums);
const { exportDashboard, exportCsv, exportExcel } = createDashboardExporter(() => ({
  hasSums, scoringEnabled, PENDING_SCORES, allRows, gridApi, COLUMNS,
}));

const ROW_HEIGHT = 60;
const HEADER_HEIGHT = 44;
const GRID_MAX_HEIGHT = 700;

function updateGridHeight() {
  if (!gridApi) return;
  const count = gridApi.getDisplayedRowCount();
  const fits = count * ROW_HEIGHT + HEADER_HEIGHT + 2 <= GRID_MAX_HEIGHT;
  const gridElement = document.getElementById("dkpGrid");
  const wantLayout = fits ? "autoHeight" : "normal";
  if (gridApi.getGridOption("domLayout") === wantLayout) return;
  gridElement.style.height = fits ? "" : `${GRID_MAX_HEIGHT}px`;
  gridApi.setGridOption("domLayout", wantLayout);
}

function makeToolbarButton(html, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "shared-style-btn";
  button.innerHTML = html;
  button.addEventListener("click", onClick);
  return button;
}

function buildToolbar() {
  const toolbar = document.getElementById("dkpToolbar");
  toolbar.replaceChildren();

  const buttons = document.createElement("div");
  buttons.className = "grid-toolbar-buttons";

  const cardButton = makeToolbarButton(cardMode ? TABLE_BUTTON_TEXT : CARD_BUTTON_TEXT, () => {
    setCardMode(!cardMode);
    cardButton.innerHTML = cardMode ? TABLE_BUTTON_TEXT : CARD_BUTTON_TEXT;
  });
  const csvButton = makeToolbarButton(
    '<i class="fa-solid fa-download" style="font-size: 14px"></i> Export CSV',
    (event) => exportDashboard(event.currentTarget, exportCsv),
  );
  const xlsxButton = makeToolbarButton(
    '<i class="fa-solid fa-file-excel" style="font-size: 14px"></i> Export Excel',
    (event) => exportDashboard(event.currentTarget, exportExcel),
  );
  const copyHtml =
    '<i class="fa-regular fa-copy" style="font-size: 14px"></i> Copy Top 18';
  const copyButton = makeToolbarButton(copyHtml, () => copyTop18(copyButton, copyHtml));
  copyButton.id = "copy-top-18";
  buttons.append(cardButton, csvButton, xlsxButton, copyButton, buildCardSortControls());

  const searchWrap = document.createElement("div");
  searchWrap.className = "grid-search";
  const input = document.createElement("input");
  input.type = "search";
  input.value = gridApi.getGridOption("quickFilterText") || "";
  input.placeholder = "Search...";
  input.setAttribute("aria-label", "Search governors");
  input.addEventListener("input", () =>
    gridApi.setGridOption("quickFilterText", input.value),
  );
  searchWrap.appendChild(input);

  toolbar.append(buttons, searchWrap);
}

function initTable(rowData) {
  hasSums = kvkHasSums(kvkContext.kvkNumber);
  allRows = rowData;

  const gridElement = document.getElementById("dkpGrid");
  const fits = rowData.length * ROW_HEIGHT + HEADER_HEIGHT + 2 <= GRID_MAX_HEIGHT;
  if (!fits) gridElement.style.height = `${GRID_MAX_HEIGHT}px`;

  gridApi = agGrid.createGrid(gridElement, {
    theme: createSiteTheme(),
    rowData,
    columnDefs: visibleColumns(),
    defaultColDef: { resizable: true, suppressMovable: true },
    rowHeight: ROW_HEIGHT,
    headerHeight: HEADER_HEIGHT,
    domLayout: fits ? "autoHeight" : "normal",
    suppressCellFocus: true,
    enableCellTextSelection: true,
    tooltipShowDelay: 300,
    localeText: { noMatchingRows: "No matching governors", noRowsToShow: "No governors" },
    onCellClicked: (event) => {
      if (event.colDef.colId === "name") onGovernorClick(event.event?.target, event.data);
    },
    onModelUpdated: () => {
      if (!gridApi) return;
      gridElement.classList.toggle("is-empty", gridApi.getDisplayedRowCount() === 0);
      gridApi.refreshCells({ columns: ["rank"], force: true });
      updateGridHeight();
      if (cardMode) renderCards();
    },
  });

  buildToolbar();

  cardsElement = document.createElement("div");
  cardsElement.id = "dkpCards";
  cardsElement.className = "dkp-cards";
  cardsGridElement = document.createElement("div");
  cardsGridElement.className = "dkp-cards-grid";
  cardsElement.appendChild(cardsGridElement);
  document.getElementById("dkpContainer").appendChild(cardsElement);
  cardsElement.addEventListener("scroll", scheduleCardLayout, { passive: true });
  new ResizeObserver(scheduleCardLayout).observe(cardsGridElement);
  document.getElementById("gridWrapper").addEventListener("click", onCardClick);
}

function onCardClick(event) {
  const card = event.target.closest(".dkp-card");
  if (card) onGovernorClick(event.target, cardRows[Number(card.dataset.row)]);
}

function onGovernorClick(target, row) {
  const nameElement = target?.closest(".gov-name-link");
  const idElement = target?.closest(".gov-id");
  if ((!nameElement && !idElement) || !row) return;

  if (nameElement) {
    openGovernorModal(String(row.id), row.name || "");
    return;
  }

  if (idElement.classList.contains("gov-id-copied")) return;
  copyText(String(row.id)).then((copied) => {
    if (!copied) return showToast("Could not copy governor ID", "error");
    const idText = idElement.querySelector(".gov-id-text");
    const original = idText.textContent;
    idText.textContent = "Copied!";
    idElement.classList.add("gov-id-copied");
    setTimeout(() => {
      idText.textContent = original;
      idElement.classList.remove("gov-id-copied");
    }, 1200);
  });
}

async function copyTop18(button, originalHtml) {
  const dkpKey = hasSums ? "sumDkp" : "dkp";
  if (!allRows.length) {
    showToast("No data loaded yet.", "info");
    return;
  }

  const text = [...allRows]
    .sort((firstAllRow, secondAllRow) => toNumberOrZero(secondAllRow[dkpKey]) - toNumberOrZero(firstAllRow[dkpKey]))
    .slice(0, 18)
    .map((row, index) => `${index + 1}. ${row.id} ${row.name}`)
    .join("\n");

  if (!(await copyText(text))) {
    showToast("Could not copy to clipboard", "error");
    return;
  }

  button.textContent = "✓ Copied!";
  button.disabled = true;
  setTimeout(() => {
    button.innerHTML = originalHtml;
    button.disabled = false;
  }, 2000);
}

let cardsElement = null;
let cardsGridElement = null;
let cardMode = false;
let cardRows = [];

const CARD_BUTTON_TEXT =
  '<i class="fa-solid fa-table-cells-large" style="font-size: 14px"></i> Card view';
const TABLE_BUTTON_TEXT =
  '<i class="fa-solid fa-table" style="font-size: 14px"></i> Table view';

function renderCard(row, rowIndex, rank) {
  const metric = (base, sum, formatValue) =>
    hasSums
      ? renderMetricStack(base, sum, formatValue)
      : `<div class="metric-stack"><div class="metric-base">${formatValue(base)}</div></div>`;
  const field = (label, html) =>
    `<div class="dkp-card-field"><span class="dkp-card-label">${label}</span><div class="dkp-card-value">${html}</div></div>`;
  const kpCssClass = toNumberOrZero(row.killPointsDiff) >= 0 ? "diff-positive" : "diff-negative";

  return `
    <div class="dkp-card" data-row="${rowIndex}">
      <div class="dkp-card-head">
        <span class="dkp-card-rank">${rank}</span>
        ${renderGovernor(row)}
      </div>
      ${field("Killpoints", `<span class="${kpCssClass}">${formatSignedNumber(row.killPointsDiff)}</span>`)}
      ${field("T4 / T5", renderTroopDiffStack(row.t4Diff, row.t5Diff))}
      ${field("Deads / Power", renderDeadsPowerDiffStack(row.deadsDiff, row.powerDiff))}
      ${hasKvkAcclaim(kvkContext.kvkNumber) ? field("Acclaim", row.acclaim == null ? "—" : formatNumber(row.acclaim)) : ""}
      ${kvkContext.showHealed ? field("Healed", row.healed == null ? "—" : formatNumber(row.healed)) : ""}
      ${field("Min DKP", metric(row.minDkp, row.sumMinDkp, formatNumber))}
      ${field("DKP", metric(row.dkp, row.sumDkp, formatNumber))}
      ${field("DKP %", metric(row.dkpPercent, row.sumDkpPercent, formatPercent))}
    </div>`;
}

const CARD_BUFFER_ROWS = 2;
let cardWindow = { start: -1, end: -1, cols: 0, stride: 0 };

function layoutCards() {
  const total = cardRows.length;
  const computedStyle = getComputedStyle(cardsGridElement);
  const columns = Math.max(1, computedStyle.gridTemplateColumns.split(" ").length);
  const rowGap = parseFloat(computedStyle.rowGap) || 0;
  const first = cardsGridElement.firstElementChild;
  const stride = (first ? first.offsetHeight : 330) + rowGap;
  const rows = Math.ceil(total / columns);
  const viewTop = Math.min(cardsElement.scrollTop, Math.max(0, rows * stride - cardsElement.clientHeight));
  const firstRow = Math.max(0, Math.floor(viewTop / stride) - CARD_BUFFER_ROWS);
  const lastRow = Math.min(
    rows - 1,
    Math.ceil((viewTop + cardsElement.clientHeight) / stride) + CARD_BUFFER_ROWS,
  );
  const start = firstRow * columns;
  const endIndex = Math.min(total, (lastRow + 1) * columns);

  const same =
    start === cardWindow.start &&
    endIndex === cardWindow.end &&
    columns === cardWindow.cols &&
    stride === cardWindow.stride;
  if (same) return;
  cardWindow = { start, end: endIndex, cols: columns, stride };

  cardsGridElement.style.paddingTop = `${firstRow * stride}px`;
  cardsGridElement.style.paddingBottom = `${Math.max(0, rows - lastRow - 1) * stride}px`;
  let html = "";
  for (let index = start; index < endIndex; index++) html += renderCard(cardRows[index], index, index + 1);
  cardsGridElement.innerHTML = html;
  if (!first && cardsGridElement.firstElementChild) layoutCards();
}

let cardLayoutFrame = 0;
function scheduleCardLayout() {
  if (!cardMode || cardLayoutFrame) return;
  cardLayoutFrame = requestAnimationFrame(() => {
    cardLayoutFrame = 0;
    layoutCards();
  });
}

const cardSortColumns = () => visibleColumns().filter(column => column.sortable !== false).map(column => column.colId);
const cardSortColumn = (columnId) => COLUMNS.find((column) => column.colId === columnId);
let cardSort = { colId: "dkp", dir: "desc" };
let cardSortElement = null;
let cardSortDirectionButton = null;

function sortCardRows(rows) {
  const getSortValue = cardSortColumn(cardSort.colId).valueGetter;
  const direction = cardSort.dir === "desc" ? -1 : 1;
  const keyed = rows.map((data, index) => ({ data, i: index, key: getSortValue({ data }) }));
  keyed.sort((firstEntry, secondEntry) => {
    const diff =
      typeof firstEntry.key === "number" && typeof secondEntry.key === "number"
        ? firstEntry.key - secondEntry.key
        : String(firstEntry.key ?? "").localeCompare(String(secondEntry.key ?? ""));
    return diff ? diff * direction : firstEntry.i - secondEntry.i;
  });
  return keyed.map((entry) => entry.data);
}

function updateCardSortDirectionButton() {
  const desc = cardSort.dir === "desc";
  cardSortDirectionButton.innerHTML = `<i class="fa-solid fa-arrow-${desc ? "down" : "up"}-wide-short" style="font-size: 14px"></i>`;
  const label = desc ? "Sorted descending, click for ascending" : "Sorted ascending, click for descending";
  cardSortDirectionButton.title = label;
  cardSortDirectionButton.setAttribute("aria-label", label);
}

function buildCardSortControls() {
  cardSortElement = document.createElement("div");
  cardSortElement.className = "card-sort";
  cardSortElement.hidden = !cardMode;

  const select = document.createElement("select");
  select.setAttribute("aria-label", "Sort cards by");
  for (const columnId of cardSortColumns()) {
    const option = document.createElement("option");
    option.value = columnId;
    option.textContent = cardSortColumn(columnId).headerName;
    select.appendChild(option);
  }
  select.value = cardSort.colId;
  select.addEventListener("change", () => {
    cardSort = { colId: select.value, dir: select.value === "name" ? "asc" : "desc" };
    updateCardSortDirectionButton();
    renderCards();
  });

  cardSortDirectionButton = makeToolbarButton("", () => {
    cardSort.dir = cardSort.dir === "desc" ? "asc" : "desc";
    updateCardSortDirectionButton();
    renderCards();
  });
  updateCardSortDirectionButton();

  cardSortElement.append(select, cardSortDirectionButton);
  return cardSortElement;
}

function renderCards() {
  const rows = [];
  gridApi.forEachNodeAfterFilter((node) => rows.push(node.data));
  cardRows = sortCardRows(rows);
  cardWindow = { start: -1, end: -1, cols: 0, stride: 0 };
  cardsElement.scrollTop = 0;
  layoutCards();
}

function setCardMode(enabled) {
  cardMode = enabled;
  document.getElementById("dkpContainer").classList.toggle("dkp-cards-on", enabled);
  cardSortElement.hidden = !enabled;
  if (enabled) renderCards();
}

function renderTopPlayers(players, dkpKey) {
  document.querySelectorAll("#top-players .player-box").forEach((playerBox) => {
    const player = players[Number(playerBox.dataset.rank) - 1];
    playerBox.querySelector(".player-name").textContent = player?.name ?? "";
    playerBox.querySelector(".player-id").textContent = player ? `ID: ${player.id ?? ""}` : "";
    const dkpElement = playerBox.querySelector(".player-dkp");
    if (dkpElement) {
      const dkp = player ? Number(player[dkpKey]) : NaN;
      dkpElement.textContent = Number.isNaN(dkp) ? "" : `${dkp.toLocaleString()} DKP`;
    }
    playerBox.style.visibility = player ? "" : "hidden";
  });
}

function renderTotals(rows = []) {
  const fields = { t4: "t4Diff", t5: "t5Diff", deads: "deadsDiff", kp: "killPointsDiff" };
  const acclaimBox = document.querySelector('.stat-box[data-stat="acclaim"]');
  acclaimBox.style.display = hasKvkAcclaim(kvkContext.kvkNumber) ? "" : "none";
  if (hasKvkAcclaim(kvkContext.kvkNumber)) fields.acclaim = "acclaim";
  const healedBox = document.querySelector('.stat-box[data-stat="healed"]');
  healedBox.style.display = kvkContext.showHealed ? "" : "none";
  if (kvkContext.showHealed) fields.healed = "healed";
  for (const [stat, field] of Object.entries(fields)) {
    const total = rows.reduce((sum, row) => sum + toNumberOrZero(row[field]), 0);
    const element = document.querySelector(`.stat-box[data-stat="${stat}"] .stat-value`);
    if (element) element.textContent = (stat === "acclaim" || stat === "healed") && !rows.some(row => row[field] != null)
      ? "—" : total.toLocaleString();
  }
}

async function recalculateDashboard(refreshRows = false) {
  const enabled = dashboardSettings.configured();
  const starting = enabled && !scoringEnabled && gridApi !== null;
  // Reload after minimums freeze or the eligible players and farm totals change.
  if (starting || refreshRows) {
    dashboardInputs = await loadDashboardInputs();
    renderTotals(dashboardInputs);
  }
  const modifiers = dashboardSettings.get();
  // Placeholders are display-only. Keep the imported inputs intact for first setup.
  const rows = enabled
    ? scoreDashboardRows(dashboardInputs, modifiers)
    : dashboardInputs.map((row) => ({ ...row, ...PENDING_SCORES }));
  renderDashboard(rows, enabled);
}

function renderDashboard(rows, enabled) {
  scoringEnabled = enabled;
  allRows = rows;
  if (gridApi) gridApi.setGridOption("rowData", allRows);
  else initTable(allRows);

  document.getElementById("top-players").hidden = !enabled;
  document.getElementById("copy-top-18").hidden = !enabled;
  document.getElementById("scoring-pending").hidden = enabled;
  if (!enabled) return;
  const dkpKey = hasSums ? "sumDkp" : "dkp";
  const top3 = [...allRows].sort((a, b) => b[dkpKey] - a[dkpKey]).slice(0, 3);
  renderTopPlayers(top3, dkpKey);
}

async function initDashboard() {
  const spinner = document.getElementById("loading-spinner");
  try {
    const { kd, kvk } = readSelection();
    const back = document.getElementById("select-kvk");
    back.href = kd ? `index.html?kd=${encodeURIComponent(kd)}` : "index.html";
    if (!kvk) {
      location.replace(back.href);
      return;
    }
    await loadKvkContext(kd, kvk);
    const title = `Kingdom ${kvkContext.kd} · KvK ${kvkContext.kvkNumber}`;
    document.title = title + " · DKP stats";
    document.getElementById("dashboard-title").textContent = title;

    initTimeline();
    if (kvkContext.scoring === "fixed") {
      // Kingdom 2552 uses its imported minimums and a fixed score formula.
      const modifiers = { t4: 5, t5: 10, deads: 15 };
      const inputs = await loadDashboardInputs();
      renderDashboard(scoreDashboardRows(inputs, modifiers), true);
      renderTotals(inputs);
    } else if (kvkContext.scoring === "imported") {
      const rows = await loadImportedScores();
      renderDashboard(rows, true);
      renderTotals(rows);
    } else {
      await dashboardSettings.load();
      dashboardInputs = await loadDashboardInputs();
      await recalculateDashboard();
      renderTotals(dashboardInputs);
      dashboardSettings.start(recalculateDashboard, () => scoringEnabled);
    }
    const settingsButton = document.getElementById("dashboard-settings-button");
    settingsButton.disabled = false;
    settingsButton.hidden = false;

    requestAnimationFrame(() => {
      document.getElementById("gridWrapper").classList.add("visible");
      setTimeout(() => tableTour.start({ automatic: true }), 450);
    });
  } catch (event) {
    console.error(event);
    document.querySelector(".stats-row").hidden = true;
    document.getElementById("dashboard-title").textContent = event.message || "Failed to load data";
    document.getElementById("dashboard-recovery").hidden = false;
  } finally {
    spinner.style.display = "none";
  }
}

const tableTour = createTableTour(() => document.getElementById(cardMode ? "dkpCards" : "dkpGrid"));

initDashboard();

