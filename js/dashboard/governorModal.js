import { hasKvkAcclaim } from "../shared/kvkFeatures.js";
// govModal
import { kvkContext, loadGovernorSeries, loadGovernorHistory, loadFarmKvKStats, activePlayerBundle, loadPlayerBundle, loadFarmOwner, loadGovernorFarms, loadPlayerProfile } from "../data/queries.js";
import { formatNumber, formatCompact, getCurrentTheme, loadVendor, escapeHtml, normalizeNumericId } from "../shared/common.js";
import { renderAccountBoxes, renderFarmKvKGroups, renderKvkGainBoxes } from "../shared/governorCards.js";
import { dashboardSettings } from "./settings.js";
import { dashboardPoints, dashboardScores } from "./calculations.js";
import { supabaseRpc, FIRST_KVK_WITH_SUMS } from "../data/client.js";
import { loadEquipmentReferenceData } from "../game/reference.js";
import { renderVipBadge, renderEquipmentSection } from "../equipment/rendering.js";
import { sharedBindings as shared_queries } from "../data/queries.js";

let inlineChart = null;

const CHART_STYLES = {
  light: {
    text: "#333",
    grid: "rgba(0,0,0,0.1)",
    pointBorder: "#ffffff",
    tooltipBg: "rgba(255,255,255,0.95)",
  },
  dark: {
    text: "#eee",
    grid: "rgba(255,255,255,0.2)",
    pointBorder: "#1e1e1e",
    tooltipBg: "rgba(40,40,40,0.95)",
  },
};

function formatSnapshotDate(snapshotDate) {
  if (!snapshotDate || typeof snapshotDate !== "string") return snapshotDate;

  if (/^\d{2}_\d{2}_\d{4}$/.test(snapshotDate)) {
    return snapshotDate.replaceAll("_", ".");
  }
  return snapshotDate;
}

const CHART_SERIES = [
  { key: "kpDiff", label: "KP Diff", color: "#dc3545" },
  { key: "powerDiff", label: "Power Diff", color: "#007bff" },
  { key: "t4Diff", label: "T4 Diff", color: "#28a745" },
  { key: "t5Diff", label: "T5 Diff", color: "#ffc107" },
  { key: "deadsDiff", label: "Deads Diff", color: "#6f42c1" },
  { key: "acclaim", label: "Acclaim", color: "#db8b24" },
  { key: "healed", label: "Healed", color: "#16a9a2" },
];

let chartSeries = [];
let activeChartKey = CHART_SERIES[0].key;

const getChartStat = (key) =>
  CHART_SERIES.find((seriesItem) => seriesItem.key === key) ?? CHART_SERIES[0];

function chartStatData(stat) {
  return chartSeries.map((row) => row[stat.key] == null ? null : Number(row[stat.key]));
}

function renderChartButtons() {
  return CHART_SERIES.filter(stat =>
    (stat.key !== "healed" || kvkContext.showHealed) &&
    (stat.key !== "acclaim" || hasKvkAcclaim(kvkContext.kvkNumber))
  ).map(
    (seriesEntry) =>
      `<button type="button" class="chart-stat-btn${seriesEntry.key === activeChartKey ? " active" : ""}" ` +
      `data-key="${seriesEntry.key}" aria-pressed="${seriesEntry.key === activeChartKey}" ` +
      `data-action="chart-stat">${seriesEntry.label}</button>`,
  ).join("");
}

function createChart(context, labels) {
  const stat = getChartStat(activeChartKey);
  inlineChart = new Chart(context, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: stat.label,
          data: chartStatData(stat),
          tension: 0.25,
          pointRadius: 3,
          borderColor: stat.color,
          backgroundColor: stat.color + "33",
		  fill: "origin",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (item) => `${item.dataset.label}: ${formatNumber(item.parsed.y)}`,
          },
        },
      },
      scales: {
        x: {},
        y: { ticks: { callback: (value) => formatCompact(value) } },
      },
    },
  });

  applyChartTheme();
}

function applyChartTheme() {
  if (!inlineChart) return;

  const styles = CHART_STYLES[getCurrentTheme()];
  inlineChart.data.datasets.forEach((dataset) => {
    dataset.pointBackgroundColor = dataset.borderColor;
    dataset.pointBorderColor = styles.pointBorder;
  });

  inlineChart.options.plugins.tooltip.backgroundColor = styles.tooltipBg;
  inlineChart.options.plugins.tooltip.titleColor = styles.text;
  inlineChart.options.plugins.tooltip.bodyColor = styles.text;

  ["x", "y"].forEach((axis) => {
    const scale = inlineChart.options.scales[axis];
    scale.ticks.color = styles.text;
    scale.grid.color = styles.grid;
  });

  inlineChart.update();
}

window.addEventListener("themechange", applyChartTheme);

function selectChartStat(key) {
  activeChartKey = getChartStat(key).key;
  document.querySelectorAll(".chart-stat-btn").forEach((button) => {
    const isActive = button.dataset.key === activeChartKey;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", isActive);
  });
  if (!inlineChart) return;

  const stat = getChartStat(activeChartKey);
  const dataset = inlineChart.data.datasets[0];
  dataset.label = stat.label;
  dataset.data = chartStatData(stat);
  dataset.borderColor = stat.color;
  dataset.backgroundColor = stat.color + "33";
  applyChartTheme();
}

function destroyChart() {
  inlineChart?.destroy();
  inlineChart = null;
}

async function updateChart(governorId) {
  const canvas = document.querySelector("#modal-chart");
  if (!canvas) return;

  const [series] = await Promise.all([loadGovernorSeries(governorId), loadVendor("chart")]);
  if (!document.body.contains(canvas)) return;
  destroyChart();
  chartSeries = series;
  createChart(
    canvas.getContext("2d"),
    series.map((row) => formatSnapshotDate(row.date)),
  );
}

function renderCollapsibleSection(title, content, defaultOpen = false) {
  const id =
    "sec_" +
    (renderCollapsibleSection._counter =
      (renderCollapsibleSection._counter || 0) + 1);

  return `
    <div class="collapsible-section">
      <div class="collapsible-header" 
           data-target="${id}" data-action="toggle-section">
        <span>${escapeHtml(title)}</span>
        <span class="collapsible-icon">${defaultOpen ? "−" : "+"}</span>
      </div>
      <div id="${id}" 
           class="collapsible-content" 
           style="display:${defaultOpen ? "block" : "none"};">
        ${content}
      </div>
    </div>
  `;
}

function switchGovernorModalTab(tab) {
  document.querySelectorAll(".gov-modal-tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tab);
  });
  document.querySelectorAll(".gov-modal-tab-pane").forEach((pane) => {
    pane.style.display = pane.id === `govTabPane-${tab}` ? "block" : "none";
  });
}

function expandAllSections() {
  document.querySelectorAll(".collapsible-content").forEach((element) => {
    element.style.display = "block";
  });

  document.querySelectorAll(".collapsible-icon").forEach((icon) => {
    icon.textContent = "−";
  });
}

function collapseAllSections() {
  document.querySelectorAll(".collapsible-content").forEach((element) => {
    element.style.display = "none";
  });

  document.querySelectorAll(".collapsible-icon").forEach((icon) => {
    icon.textContent = "+";
  });
}

function toggleSection(id) {
  const element = document.getElementById(id);
  const header = element.previousElementSibling;
  const icon = header.querySelector(".collapsible-icon");

  if (element.style.display === "none") {
    element.style.display = "block";
    icon.textContent = "−";
  } else {
    element.style.display = "none";
    icon.textContent = "+";
  }
}

function renderFarmOwnerInfo(owner) {
  if (!owner) return "";
  return renderCollapsibleSection(
    "Main Account Owner",
    renderAccountBoxes([owner]),
    true,
  );
}

function renderFarmsBoxes(rows) {
  if (!rows.length)
    return `<div class="gov-modal-empty">No farm accounts found.</div>`;
  return renderCollapsibleSection(
    "Farm Accounts",
    renderAccountBoxes(rows),
    false,
  );
}

function renderFarmKvKBoxes(rows) {
  if (!rows.length)
    return `<div class="gov-modal-empty">No KvK data found for farm accounts.</div>`;

  const kvkBlocks = renderFarmKvKGroups(rows)
    .map((group) => renderCollapsibleSection(group.kvk,
      `<div data-farm-kvk="${escapeHtml(group.kvk)}">${group.html}</div>`, false))
    .join("");

  return renderCollapsibleSection(
    "Farm Accounts – KvK Stats (All KvKs)",
    kvkBlocks,
    false,
  );
}

function scoreGovernorHistory(governorId) {
  if (kvkContext.scoring !== "dashboard") {
    return { history: loadGovernorHistory(governorId), farmKvK: loadFarmKvKStats(governorId) };
  }
  const farmPoints = new Map();
  const scored = (row) => dashboardSettings.configured(row.kvkNumber);
  const farmKvK = loadFarmKvKStats(governorId).filter(scored).map((farm) => {
    const dkp = dashboardPoints(farm, dashboardSettings.get(farm.kvkNumber));
    farmPoints.set(farm.kvkNumber, (farmPoints.get(farm.kvkNumber) ?? 0) + dkp);
    return { ...farm, ...dashboardScores(farm, dkp) };
  });
  farmKvK.sort((a, b) => a.kvkNumber - b.kvkNumber || b.dkp - a.dkp);

  const history = loadGovernorHistory(governorId).filter(scored).map((row) => {
    const points = dashboardPoints(row, dashboardSettings.get(row.kvkNumber));
    const extra = row.hasFarmRollup ? farmPoints.get(row.kvkNumber) : 0;
    return { ...row, ...dashboardScores(row, points, extra) };
  });
  return { history, farmKvK };
}

// Keep the chart, selected tab and expanded sections intact during a settings refresh.
function refreshGovernorScores() {
  const historyView = document.getElementById("gov-history-scores");
  if (!historyView || !activePlayerBundle) return;
  const { history, farmKvK } = scoreGovernorHistory(activePlayerBundle.id);
  historyView.innerHTML = renderKvkGainBoxes(history);
  const groups = new Map(renderFarmKvKGroups(farmKvK).map((group) => [group.kvk, group.html]));
  document.querySelectorAll("[data-farm-kvk]").forEach((view) => {
    view.innerHTML = groups.get(view.dataset.farmKvk) ?? "";
  });
}

let governorModalToken = 0;

async function openGovernorModal(governorId, governorName) {
  const token = ++governorModalToken;
  destroyChart();
  chartSeries = [];
  shared_queries.activePlayerBundle = null;
  const overlay = document.getElementById("govModalOverlay");
  const body = document.getElementById("govModalBody");
  const subtitle = document.getElementById("govModalSubtitle");
  const safeGovernorId = normalizeNumericId(governorId);

  const editLink = document.getElementById("edit-eq");
  if (editLink) {
    editLink.href = safeGovernorId
      ? `equipment.html?govId=${encodeURIComponent(safeGovernorId)}`
      : "equipment.html";
  }

  if (!safeGovernorId) {
    subtitle.textContent = "";
    body.innerHTML = `<div class="gov-modal-empty">Invalid governor ID.</div>`;
    overlay.classList.add("open");
    document.body.style.overflow = "hidden";
    return;
  }

  governorId = safeGovernorId;

  subtitle.textContent = governorName ? `${governorName} (${governorId})` : `ID: ${governorId}`;
  body.innerHTML = `<div class="gov-modal-loading"><div class="spinner"></div><span>Loading…</span></div>`;
  overlay.classList.add("open");
  document.body.style.overflow = "hidden";

  {
    const safeRender = (label, renderCallback) => {
      try {
        return renderCallback();
      } catch (event) {
        console.error("[modal:" + label + "]", event);
        return "";
      }
    };
    try {
      const [bundle] = await Promise.all([
        kvkContext.scoring !== "dashboard"
          ? loadPlayerBundle(governorId, kvkContext.kd)
          : supabaseRpc("dashboard_governor_inputs", {
              p_kvk_id: kvkContext.kvkId,
              p_kd: kvkContext.kd,
              p_gov: Number(governorId),
              p_first_sums: FIRST_KVK_WITH_SUMS,
            }),
        loadEquipmentReferenceData(),
      ]);
      if (token !== governorModalToken) return;
      shared_queries.activePlayerBundle = { id: governorId, bundle };
      const { history, farmKvK } = scoreGovernorHistory(governorId);
      const farmOwner = loadFarmOwner(governorId);
      const farms = loadGovernorFarms(governorId);
      const profile = loadPlayerProfile(governorId);
      const chartSection = `
	    <div class="modal-chart-section">
	      <div class="chart-stat-buttons" role="group" aria-label="Chart stat">${renderChartButtons()}</div>
	      <div class="modal-chart" style="height:400px;">
	        <canvas id="modal-chart"></canvas>
	      </div>
	    </div>
	  `;
      body.innerHTML =
        '<div class="gov-modal-tabs">' +
        '  <button type="button" class="gov-modal-tab active" data-tab="chart" data-action="tab">Chart</button>' +
        '  <button type="button" class="gov-modal-tab" data-tab="stats" data-action="tab">Statistics</button>' +
        '  <button type="button" class="gov-modal-tab" data-tab="equipment" data-action="tab">Equipment</button>' +
        "</div>" +
        '<div class="gov-modal-tab-pane" id="govTabPane-chart">' +
        chartSection +
        "</div>" +
        '<div class="gov-modal-tab-pane" id="govTabPane-stats" style="display:none;">' +
        '<div class="modal-controls">' +
        '  <button data-action="expand">Expand All</button>' +
        '  <button data-action="collapse">Collapse All</button>' +
        "</div>" +
        safeRender("farmOwner", () => renderFarmOwnerInfo(farmOwner)) +
        safeRender("history", () =>
          renderCollapsibleSection(
            "Governor History",
            `<div id="gov-history-scores">${renderKvkGainBoxes(history)}</div>`,
            false,
          ),
        ) +
        safeRender("farms", () => renderFarmsBoxes(farms)) +
        safeRender("farmKvK", () => renderFarmKvKBoxes(farmKvK)) +
        "</div>" +
        '<div class="gov-modal-tab-pane" id="govTabPane-equipment" style="display:none;">' +
        renderVipBadge(profile?.vip_level) +
        safeRender("equipment", () => renderEquipmentSection(governorId)) +
        "</div>";
      updateChart(governorId).catch((error) => {
        if (token !== governorModalToken) return;
        console.error("updateChart:", error);
        const canvas = document.querySelector("#modal-chart");
        if (canvas?.parentElement)
          canvas.parentElement.innerHTML = `<div class="gov-modal-empty">Could not load the chart.</div>`;
      });
    } catch (error) {
      if (token !== governorModalToken) return;
      console.error("openGovernorModal:", error);
      body.innerHTML = `<div class="gov-modal-empty">Error: ${escapeHtml(String(error))}</div>`;
    }
  }
}

function closeGovernorModal() {
  ++governorModalToken;
  destroyChart();
  chartSeries = [];
  shared_queries.activePlayerBundle = null;
  document.getElementById("govModalBody").replaceChildren();
  document.getElementById("govModalOverlay").classList.remove("open");
  document.body.style.overflow = "";
}

document
  .getElementById("govModalClose")
  .addEventListener("click", closeGovernorModal);

document.getElementById("govModalOverlay").addEventListener("click", (event) => {
  const action = event.target.closest("[data-action]");
  if (action) {
    switch (action.dataset.action) {
      case "chart-stat": selectChartStat(action.dataset.key); break;
      case "toggle-section": toggleSection(action.dataset.target); break;
      case "tab": switchGovernorModalTab(action.dataset.tab); break;
      case "expand": expandAllSections(); break;
      case "collapse": collapseAllSections(); break;
    }
  }
  if (event.target === event.currentTarget) closeGovernorModal();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeGovernorModal();
});

export { refreshGovernorScores, openGovernorModal, closeGovernorModal };
