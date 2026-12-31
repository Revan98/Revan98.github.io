(() => {
  localforage.config({ name: "dkp_web_app" });

  const KEY_MULTIPLIERS = "multipliers";
  const KEY_POWER_RANGES = "power_ranges";
  const KEY_VACATION_LIST = "vacation_list";
  const KEY_MIN_DKP = "min_dkp";
  const KEY_MIN_DKP_SIG = "min_dkp_signature";
  const KEY_CALCULATE_DKP = "calculate_dkp";

  const dkpToggle = document.getElementById("calculate-dkp");
  const scoringSettings = document.getElementById("dkp-scoring-settings");
  const t4Element = document.getElementById("t4");
  const t5Element = document.getElementById("t5");
  const deadsElement = document.getElementById("deads");
  const saveMultiplierButton = document.getElementById("save-multipliers");

  const powerRangeMin = document.getElementById("pr-min");
  const powerRangeMax = document.getElementById("pr-max");
  const powerRangePercent = document.getElementById("pr-percent");
  const powerRangeAddButton = document.getElementById("pr-add");
  const powerRangeSaveButton = document.getElementById("pr-save");

  const vacationInput = document.getElementById("vacation-input");
  const vacationSaveButton = document.getElementById("vac-save");
  const vacationClearButton = document.getElementById("vac-clear");

  const file1Element = document.getElementById("file1");
  const file2Element = document.getElementById("file2");
  const deadsAdjustment = document.getElementById("deads-adjustment");
  const enablePenalties = document.getElementById("enable-deads-penalties");
  const defaultPercent = document.getElementById("deads-default-percent");
  const penaltySection = document.getElementById("deads-penalties");
  const penaltyList = document.getElementById("deads-penalty-rows");
  const penaltyTemplate = document.getElementById("deads-penalty-template");
  const penaltyRows = new Map();
  const playerNames = new Map();
  const deadsCount = document.getElementById("deads-count");
  const deadsClear = document.getElementById("deads-clear");
  const deadsPicker = document.getElementById("deads-picker");
  const deadsSearch = document.getElementById("deads-search");
  const deadsSelectAll = document.getElementById("deads-select-all");
  const deadsPlayers = document.getElementById("deads-players");
  const runButton = document.getElementById("run-dkp");
  const progressElement = document.getElementById("progress");
  const resultsInfo = document.getElementById("results-info");

  const exportX = document.getElementById("export-xlsx");
  const exportC = document.getElementById("export-csv");
  const exportJ = document.getElementById("export-json");

  const exportSettingsButton = document.getElementById("export-settings");
  const importSettingsButton = document.getElementById("import-settings");
  const importSettingsFile = document.getElementById("import-settings-file");
  const clearMinButton = document.getElementById("clear-min-dkp");

  const ignoreCityHallElement = document.getElementById("ignore-ch");

  let powerRanges = [];
  let multipliers = { t4: 0.0, t5: 0.0, deads: 0.0 };
  let vacationList = [];
  let minDkpMap = {};
  let minDkpSignature = null;
  let lastResults = null;
  let skippedCount = 0;
  let farmLinksPromise = null;

  function setExportEnabled(enabled) {
    ["export-xlsx", "export-csv", "export-json"].forEach((id) => {
      document.getElementById(id).disabled = !enabled;
    });
  }

  setExportEnabled(false);

  async function loadAllFromStorage() {
    dkpToggle.checked = (await localforage.getItem(KEY_CALCULATE_DKP)) !== false;
    syncDkpMode();
    const savedMultipliers = await localforage.getItem(KEY_MULTIPLIERS);
    if (savedMultipliers) multipliers = savedMultipliers;
    const savedPowerRanges = await localforage.getItem(KEY_POWER_RANGES);
    if (Array.isArray(savedPowerRanges)) powerRanges = savedPowerRanges.slice();
    const savedVacationList = await localforage.getItem(KEY_VACATION_LIST);
    if (Array.isArray(savedVacationList)) vacationList = savedVacationList.slice();
    const savedMinDkpMap = await localforage.getItem(KEY_MIN_DKP);
    if (savedMinDkpMap && typeof savedMinDkpMap === "object") minDkpMap = savedMinDkpMap;
    const savedSignature = await localforage.getItem(KEY_MIN_DKP_SIG);
    minDkpSignature = typeof savedSignature === "string" ? savedSignature : null;
  }

  function getPowerRangesSignature() {
    return JSON.stringify(
      powerRanges
        .map((range) => [
          Number(range.min_power),
          range.max_power === null || range.max_power === undefined ? null : Number(range.max_power),
          Number(range.percentage),
        ])
        .sort((a, b) => a[0] - b[0]),
    );
  }

  async function saveMultipliers() {
    multipliers = {
      t4: parseFloat(t4Element.value) || 0,
      t5: parseFloat(t5Element.value) || 0,
      deads: parseFloat(deadsElement.value) || 0,
    };
    await localforage.setItem(KEY_MULTIPLIERS, multipliers);
    showToast("Multipliers saved locally.");
  }

  async function savePowerRangesToStorage() {
    powerRanges.sort((firstPowerRange, secondPowerRange) => firstPowerRange.min_power - secondPowerRange.min_power);
    await localforage.setItem(KEY_POWER_RANGES, powerRanges);
    showToast("Power ranges saved locally.");
  }

  async function saveVacationList() {
    const raw = vacationInput.value.trim();
    if (!raw) {
      vacationList = [];
    } else {
      vacationList = raw
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
    }
    await localforage.setItem(KEY_VACATION_LIST, vacationList);
    showToast("Vacation list saved.");
  }

  async function clearVacationList() {
    if (!confirm("Clear vacation list (set to empty)?")) return;
    vacationList = [];
    vacationInput.value = "";
    await localforage.setItem(KEY_VACATION_LIST, vacationList);
    showToast("Vacation list cleared.");
  }

  async function saveMinDkpMap() {
    await localforage.setItem(KEY_MIN_DKP, minDkpMap);
    await localforage.setItem(KEY_MIN_DKP_SIG, minDkpSignature);
  }

  async function clearAllMinDkp() {
    if (!confirm("Are you sure? This will remove all stored Min DKP values."))
      return;
    await localforage.removeItem(KEY_MIN_DKP);
    await localforage.removeItem(KEY_MIN_DKP_SIG);
    minDkpMap = {};
    minDkpSignature = null;
    showToast("All Min DKP values cleared.");
  }

  function validatePowerRange(newItem, ranges, editingIndex = null) {
    const others = ranges.filter((_, index) => index !== editingIndex);

    for (const otherRange of others) {
      const rMin = otherRange.min_power;
      const rMax = otherRange.max_power ?? Infinity;
      const nMin = newItem.min_power;
      const nMax = newItem.max_power ?? Infinity;
      const overlaps = nMin <= rMax && nMax >= rMin;
      if (overlaps) {
        return `Range ${nMin}-${newItem.max_power ?? "∞"} overlaps with existing range ${rMin}-${otherRange.max_power ?? "∞"}.`;
      }
      if (newItem.max_power === null) {
        const hasInfinity = ranges.some(
          (range, index) => index !== editingIndex && range.max_power === null,
        );
        if (hasInfinity) {
          return "Only one open-ended (∞) range is allowed.";
        }
      }
    }
    return null;
  }

  function renderPowerRanges() {
    const rowActions = (index, type) =>
      type === "display"
        ? `<button class="primary pr-edit" data-idx="${index}">Edit</button>
           <button class="secondary pr-delete" data-idx="${index}">Delete</button>`
        : "";
    createSiteTable(document.querySelector("#power-table"), {
      plain: true,
      columns: [
        { title: "Min Power" },
        { title: "Max Power" },
        { title: "%" },
        { title: "Actions", render: rowActions, orderable: false },
      ],
      data: powerRanges.map((powerRange, index) => [powerRange.min_power, powerRange.max_power, powerRange.percentage, index]),
    });
  }

  document.querySelector("#power-table").addEventListener("click", async (event) => {
    const button = event.target.closest(".pr-edit, .pr-delete");
    if (!button) return;
    const index = Number(button.dataset.idx);
    const row = powerRanges[index];
    if (!row) return;

    if (button.classList.contains("pr-edit")) {
      powerRangeMin.value = row.min_power;
      powerRangeMax.value = row.max_power ?? "";
      powerRangePercent.value = row.percentage;
      powerRangeAddButton.dataset.editIdx = index;
      powerRangeAddButton.textContent = "Update";
    } else {
      if (!confirm("Delete this range?")) return;
      powerRanges.splice(index, 1);
      await savePowerRangesToStorage();
      renderPowerRanges();
    }
  });

  powerRangeAddButton.addEventListener("click", async () => {
    const minv = parseInt(powerRangeMin.value, 10);
    if (Number.isNaN(minv)) return showToast("Min power must be an integer");

    const maxRaw = powerRangeMax.value.trim();
    const maxv =
      maxRaw === ""
        ? null
        : /^-?\d+$/.test(maxRaw)
          ? parseInt(maxRaw, 10)
          : null;
    if (maxRaw !== "" && maxv === null) {
      return showToast("Max power must be an integer or left empty.");
    }
    if (maxv !== null && maxv < minv) {
      return showToast("Max power must be greater than or equal to Min power.");
    }

    const percent = parseFloat(powerRangePercent.value);
    if (Number.isNaN(percent)) return showToast("Percentage required (e.g. 0.6)");

    const item = { min_power: minv, max_power: maxv, percentage: percent };
    const editIndex =
      "editIdx" in powerRangeAddButton.dataset ? Number(powerRangeAddButton.dataset.editIdx) : null;
    const error = validatePowerRange(item, powerRanges, editIndex);
    if (error) {
      showToast(
        error +
          "\n\nExample fix:\nIf last range ends at 100, next should start at 101.",
      );
      return;
    }

    if (editIndex !== null) {
      powerRanges[editIndex] = item;
      delete powerRangeAddButton.dataset.editIdx;
      powerRangeAddButton.textContent = "Add / Update";
    } else {
      powerRanges.push(item);
    }

    await savePowerRangesToStorage();
    renderPowerRanges();

    powerRangeMin.value = powerRangeMax.value = powerRangePercent.value = "";
  });

  powerRangeSaveButton.addEventListener("click", async () => {
    await savePowerRangesToStorage();
    renderPowerRanges();
  });

  // The player picker and the calculation share the same parsed scans.
  const scanCache = new WeakMap();
  function readScan(file) {
    if (!scanCache.has(file)) {
      scanCache.set(file, readSpreadsheetFile(file).catch((error) => {
        scanCache.delete(file);
        throw error;
      }));
    }
    return scanCache.get(file);
  }

  async function readSpreadsheetFile(file) {
    if (!file) throw new Error("No file provided");
    const arrBuf = await file.arrayBuffer();
    const workbook = XLSX.read(arrBuf, { type: "array" });
    // Deep scans put the kingdom summary before the individual governors.
    const idHeaders = ["governor id", "character id", "id"];
    const normalizeHeader = (key) => key.trim().toLowerCase().replace(/\s+/g, " ");
    const sheet = workbook.Sheets.Governors;
    if (!sheet) throw new Error(`${file.name} must contain a worksheet named exactly "Governors".`);
    const json = XLSX.utils.sheet_to_json(sheet, { defval: null });
    if (!json.length || !Object.keys(json[0]).some((key) => idHeaders.includes(normalizeHeader(key)))) {
      throw new Error(`The Governors sheet in ${file.name} needs data and a Governor ID, Character ID or ID column.`);
    }

    return json.map((row) => {
      const normalized = {};
      Object.keys(row).forEach((columnKey) => {
        const key = normalizeHeader(columnKey);
        const value = row[columnKey];
        if (idHeaders.includes(key)) normalized.ID = value;
        else if (["username", "name"].includes(key)) normalized.Name = value;
        else if (["current power", "power"].includes(key))
          normalized.Power = value;
        else if (["total kill points", "kill points", "killpoints", "kills"].includes(key))
          normalized.Killpoints = value;
        else if (["deaths", "deads"].includes(key)) normalized.Deads = value;
        else if (["t4", "t4 kills", "tier 4 kills"].includes(key))
          normalized["T4 Kills"] = value;
        else if (["t5", "t5 kills", "tier 5 kills"].includes(key))
          normalized["T5 Kills"] = value;
        else if (
          ["ch", "city hall", "cityhall", "city hall level"].includes(key)
        )
          normalized.CH = value;
        else if (key === "acclaim") normalized.Acclaim = value;
        else if (key === "healed troops") normalized.healedTroops = value;
        else normalized[columnKey] = value;
      });
      return normalized;
    });
  }

  function createPenaltyRow(id) {
    const row = penaltyTemplate.content.firstElementChild.cloneNode(true);
    const player = row.querySelector("strong");
    const type = row.querySelector("select");
    const percent = row.querySelector(".penalty-percent");
    const fixed = row.querySelector(".penalty-fixed");
    row.dataset.playerId = id;
    type.setAttribute("aria-label", `Penalty type for ${id}`);
    percent.setAttribute("aria-label", `Percentage reduction for ${id}`);
    fixed.setAttribute("aria-label", `Fixed deduction for ${id}`);
    percent.placeholder = defaultPercent.value;
    type.addEventListener("change", () => {
      percent.hidden = type.value === "fixed";
      fixed.hidden = type.value !== "fixed";
      if (enablePenalties.checked) resetResults();
    });
    return { row, player, type, percent, fixed };
  }

  function syncPenaltyRows() {
    // Include checked players even when the current search hides them.
    const ids = new Set();
    for (const input of deadsPlayers.querySelectorAll("input:checked")) ids.add(input.value);
    for (const [id, fields] of penaltyRows) {
      if (!ids.has(id)) {
        fields.row.remove();
        penaltyRows.delete(id);
      }
    }
    const list = document.createDocumentFragment();
    for (const id of ids) {
      if (!penaltyRows.has(id)) {
        const fields = createPenaltyRow(id);
        penaltyRows.set(id, fields);
        list.append(fields.row);
      }
      const name = playerNames.get(id);
      const { player } = penaltyRows.get(id);
      const title = name ? `${id} — ${name}` : id;
      if (player.textContent !== title) player.textContent = title;
    }
    penaltyList.append(list);
    deadsCount.textContent = `${penaltyRows.size} selected`;
    deadsClear.disabled = !penaltyRows.size;
    penaltySection.hidden = !penaltyRows.size;
    if (enablePenalties.checked) resetResults();
  }

  function readDeadsPenalties() {
    const penalties = new Map();
    if (!enablePenalties.checked) return penalties;

    function invalid(field, message) {
      field.focus();
      showToast(message, "error");
      return null;
    }

    if (!penaltyRows.size) {
      deadsPicker.open = true;
      return invalid(deadsSearch, "Select at least one player from the scans for the deads penalty.");
    }
    for (const [id, { type, percent, fixed }] of penaltyRows) {
      if (type.value === "fixed") {
        const amount = fixed.valueAsNumber;
        if (!Number.isSafeInteger(amount) || amount < 0) {
          return invalid(fixed, `Enter a whole number of zero or more for player ${id}'s fixed deduction.`);
        }
        penalties.set(id, { type: "fixed", value: amount });
      } else {
        const field = percent.value === "" && !percent.validity.badInput ? defaultPercent : percent;
        const value = field.valueAsNumber;
        if (!Number.isFinite(value) || value < 0 || value > 100) {
          const label = field === defaultPercent ? "the default" : `player ${id}`;
          return invalid(field, `Enter a percentage from 0 to 100 for ${label}.`);
        }
        penalties.set(id, { type: "percent", value });
      }
    }
    return penalties;
  }

  function adjustedDeadsGain(gain, penalty) {
    if (!penalty || gain <= 0) return gain;
    if (penalty.type === "fixed") return Math.max(0, gain - penalty.value);
    return Math.round(gain - gain * penalty.value / 100);
  }

  function resetResults() {
    if (!lastResults) return;
    lastResults = null;
    setExportEnabled(false);
    const table = document.getElementById("result-table");
    destroySiteTable(table);
    table.style.display = "none";
    progressElement.value = 0;
    resultsInfo.textContent = "Run the calculation again to update the results.";
  }

  function syncDkpMode() {
    scoringSettings.hidden = !dkpToggle.checked;
    clearMinButton.hidden = !dkpToggle.checked;
    runButton.textContent = dkpToggle.checked ? "Calculate DKP" : "Calculate gains";
  }

  function filterDeadsPlayers() {
    const search = deadsSearch.value.trim().toLowerCase();
    let shown = 0;
    for (const label of deadsPlayers.querySelectorAll("label")) {
      label.hidden = !label.textContent.toLowerCase().includes(search);
      if (!label.hidden) shown++;
    }
    deadsSelectAll.disabled = !shown;
    deadsSelectAll.textContent = shown ? `Select all shown (${shown})` : "No matches";
  }

  async function loadDeadsPlayers() {
    const files = [file1Element.files[0], file2Element.files[0]];
    deadsSelectAll.disabled = true;
    deadsSelectAll.textContent = "Select all shown";
    if (!files.some(Boolean)) {
      deadsPlayers.textContent = "Choose a scan above to list players.";
      syncPenaltyRows();
      return;
    }

    deadsPlayers.textContent = "Reading players…";
    const isCurrent = () => files[0] === file1Element.files[0] && files[1] === file2Element.files[0];
    try {
      const scans = await Promise.all(files.filter(Boolean).map(readScan));
      if (!isCurrent()) return;
      playerNames.clear();
      for (const scan of scans) {
        for (const row of scan) {
          const id = normalizeNumericId(row.ID);
          if (id) playerNames.set(id, row.Name ?? playerNames.get(id) ?? "");
        }
      }

      const list = document.createDocumentFragment();
      for (const [id, name] of playerNames) {
        const label = document.createElement("label");
        label.className = "dkp-toggle";
        const input = document.createElement("input");
        input.type = "checkbox";
        input.setAttribute("role", "switch");
        input.value = id;
        input.checked = penaltyRows.has(id);
        const slider = document.createElement("span");
        slider.className = "toggle-slider";
        slider.setAttribute("aria-hidden", "true");
        label.append(input, slider, name ? `${id} — ${name}` : id);
        list.append(label);
      }
      deadsPlayers.replaceChildren(list);
      if (!playerNames.size) deadsPlayers.textContent = "No player IDs found in the scans.";
      syncPenaltyRows();
      filterDeadsPlayers();
    } catch (error) {
      if (!isCurrent()) return;
      deadsPlayers.textContent = `Could not read the scans. ${error.message}`;
      syncPenaltyRows();
    }
  }

  dkpToggle.addEventListener("change", () => {
    syncDkpMode();
    resetResults();
    localforage.setItem(KEY_CALCULATE_DKP, dkpToggle.checked).catch(() => {
      showToast("Could not save your DKP preference in this browser.", "error");
    });
  });
  ignoreCityHallElement.addEventListener("change", resetResults);
  enablePenalties.addEventListener("change", () => {
    if (enablePenalties.checked && !penaltyRows.size) deadsPicker.open = true;
    resetResults();
  });
  defaultPercent.addEventListener("input", () => {
    for (const { percent } of penaltyRows.values()) percent.placeholder = defaultPercent.value;
    if (enablePenalties.checked) resetResults();
  });
  penaltyList.addEventListener("input", () => {
    if (enablePenalties.checked) resetResults();
  });
  deadsClear.addEventListener("click", () => {
    for (const input of deadsPlayers.querySelectorAll("input:checked")) input.checked = false;
    syncPenaltyRows();
  });
  deadsPicker.addEventListener("toggle", () => {
    if (deadsPicker.open && !playerNames.size) loadDeadsPlayers();
  });
  deadsSearch.addEventListener("input", filterDeadsPlayers);
  deadsPlayers.addEventListener("change", syncPenaltyRows);
  deadsSelectAll.addEventListener("click", () => {
    for (const input of deadsPlayers.querySelectorAll("label:not([hidden]) input")) {
      input.checked = true;
    }
    syncPenaltyRows();
  });
  for (const fileInput of [file1Element, file2Element]) {
    fileInput.addEventListener("change", () => {
      resetResults();
      playerNames.clear();
      if (deadsPicker.open || penaltyRows.size) loadDeadsPlayers();
    });
  }

  function getMinDkpPercent(power) {
    for (const powerRange of powerRanges) {
      if (powerRange.max_power === null) {
        if (power >= powerRange.min_power) return Number(powerRange.percentage);
      } else {
        if (power >= powerRange.min_power && power <= powerRange.max_power)
          return Number(powerRange.percentage);
      }
    }
    return 0.6;
  }

  function safeNumber(value) {
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : 0;
  }

  function healedGain(startRow, endRow) {
    const values = [startRow.healedTroops, endRow.healedTroops];
    const missing = (value) => value == null || String(value).trim() === "" || !Number.isFinite(Number(value));
    if (values.some(missing)) return null;
    return Math.round(endRow.healedTroops - startRow.healedTroops);
  }

  function isVacationRow(row) {
    return vacationList.includes(String(row?.ID ?? "").trim());
  }

  function loadFarmLinks() {
    if (farmLinksPromise) return farmLinksPromise;

    farmLinksPromise = (async () => {
      const rows = await supabaseSelectAll(
        "farm_accounts",
        "select=player_id,main_id&acc_type=ilike.farm&main_id=not.is.null&order=player_id.asc",
      );
      const links = new Map();
      rows.forEach(({ player_id, main_id }) => {
        const farmId = normalizeNumericId(player_id);
        const mainId = normalizeNumericId(main_id);
        if (!farmId || !mainId || farmId === mainId) return;
        if (!links.has(mainId)) links.set(mainId, []);
        links.get(mainId).push(farmId);
      });
      return links;
    })().catch((error) => {
      console.warn("[DKP] Farm rollup unavailable:", error);
      farmLinksPromise = null;
      showToast(
        "Could not load farm accounts, so the Sum columns will NOT include farms. Run the calculation again.",
        "error",
        10000,
      );
      return new Map();
    });

    return farmLinksPromise;
  }

  async function applyFarmRollups(rows) {
    const byId = new Map();
    rows.forEach((row) => {
      const id = normalizeNumericId(row.ID);
      if (id) byId.set(id, row);
    });

    rows.forEach((row) => {
      if (isVacationRow(row)) return;
      row["Sum Min DKP"] = Math.round(safeNumber(row["Min DKP"]));
      row["Sum DKP"] = Math.round(safeNumber(row.DKP));
      row["Sum DKP%"] = row["Sum Min DKP"]
        ? Number((row["Sum DKP"] / row["Sum Min DKP"]).toFixed(4))
        : 0;
    });

    const links = await loadFarmLinks();
    links.forEach((farmIds, mainId) => {
      const main = byId.get(mainId);
      if (!main || isVacationRow(main)) return;

      let sumMinDkp = safeNumber(main["Min DKP"]);
      let sumDkp = safeNumber(main.DKP);

      farmIds.forEach((farmId) => {
        const farm = byId.get(farmId);
        if (!farm || isVacationRow(farm)) return;
        sumMinDkp += safeNumber(farm["Min DKP"]);
        sumDkp += safeNumber(farm.DKP);
      });

      main["Sum Min DKP"] = Math.round(sumMinDkp);
      main["Sum DKP"] = Math.round(sumDkp);
      main["Sum DKP%"] = sumMinDkp
        ? Number((sumDkp / sumMinDkp).toFixed(4))
        : 0;
    });
  }

  function getCityHallLevelFromRow(row) {
    if (
      !row ||
      row.CH === undefined ||
      row.CH === null ||
      String(row.CH).trim() === ""
    )
      return null;
    const cityHallLevel = Number(row.CH);
    return Number.isFinite(cityHallLevel) ? cityHallLevel : null;
  }

  function dkpFields(id, power, t4Gain, t5Gain, deadsGain) {
    const minimum = minDkpMap[id] !== undefined
      ? Number(minDkpMap[id])
      : Math.round(power * getMinDkpPercent(power));
    const score = Math.round(t4Gain * multipliers.t4 + t5Gain * multipliers.t5 + deadsGain * multipliers.deads);
    const ratio = minimum ? score / minimum : 0;
    return {
      "Min DKP": Math.round(minimum),
      DKP: score,
      "DKP%": Number.isFinite(ratio) ? Number(ratio.toFixed(4)) : 0,
      "Sum Min DKP": 0,
      "Sum DKP": 0,
      "Sum DKP%": 0,
    };
  }

  async function calculateResults(firstFile, secondFile, penalties, includeDkp) {
    setExportEnabled(false);
    progressElement.value = 5;

    const [df1Raw, df2Raw] = await Promise.all([
      readScan(firstFile),
      readScan(secondFile),
    ]);
    progressElement.value = 20;

    const mapById = (arr) => {
      const rowsById = {};
      arr.forEach((row) => {
        const idString = String(row.ID ?? "").trim();
        if (!idString) return;
        rowsById[idString] = row;
      });
      return rowsById;
    };

    const includeHealed = [df1Raw, df2Raw].every((rows) =>
      Object.hasOwn(rows[0], "healedTroops"),
    );
    const map1 = mapById(df1Raw);
    const map2 = mapById(df2Raw);

    progressElement.value = 35;

    const allIdsSet = new Set([...Object.keys(map1), ...Object.keys(map2)]);
    const allIds = Array.from(allIdsSet);
    let filteredIds;

    if (ignoreCityHallElement.checked) {
      filteredIds = allIds;
      skippedCount = 0;
    } else {
      filteredIds = allIds.filter((id) => {
        const firstCityHallLevel = getCityHallLevelFromRow(map1[id]);
        const secondCityHallLevel = getCityHallLevelFromRow(map2[id]);
        return firstCityHallLevel === 25 || secondCityHallLevel === 25;
      });

      skippedCount = allIds.length - filteredIds.length;
    }

    if (includeDkp) {
      await ensureMinDkpForIds(filteredIds, df1Raw, df2Raw, map1, map2);
    }
    progressElement.value = 55;

    const results = [];
    let reducedCount = 0;

    for (const id of filteredIds) {
      const startRow = map1[id] || {};
      const endRow = map2[id] || {};
      const name = (endRow.Name ?? startRow.Name ?? "Missing") + "";
      const powerValue = safeNumber(endRow.Power ?? startRow.Power ?? 0);
      const tier4Gain = safeNumber(endRow["T4 Kills"]) - safeNumber(startRow["T4 Kills"]);
      const tier5Gain = safeNumber(endRow["T5 Kills"]) - safeNumber(startRow["T5 Kills"]);
      const killPointsGain = safeNumber(endRow.Killpoints) - safeNumber(startRow.Killpoints);
      const deadsDiff = safeNumber(endRow.Deads) - safeNumber(startRow.Deads);

      // Score the same whole-number gain that appears in the grid and exports.
      const deadsGain = adjustedDeadsGain(deadsDiff, penalties.get(id));

      const status =
        startRow.Power === undefined || startRow.Power === null || startRow.Power === ""
          ? "missing in start"
          : endRow.Power === undefined || endRow.Power === null || endRow.Power === ""
            ? "missing in new"
            : "OK";

      const row = {
        ID: id,
        Name: name,
        Power: powerValue,
        "KP gained": Math.round(killPointsGain),
        "T4 gained": Math.round(tier4Gain),
        "T5 gained": Math.round(tier5Gain),
        "Deads gained": Math.round(deadsGain),
        ...(includeHealed ? { Healed: healedGain(startRow, endRow) } : {}),
        ...(includeDkp ? dkpFields(id, powerValue, tier4Gain, tier5Gain, deadsGain) : {}),
        Status: status,
        Deads: safeNumber(endRow.Deads ?? startRow.Deads),
        "Power diff": Math.round(safeNumber(endRow.Power) - safeNumber(startRow.Power)),
        Acclaim: safeNumber(endRow["Acclaim"]),
        Vacation: isVacationRow({ ID: id }) ? "YES" : "NO",
      };

      if (status === "missing in start" || status === "missing in new") {
        Object.keys(row).forEach((key) => {
          if (!["ID", "Name", "Power", "Status", "Vacation", "Healed"].includes(key)) {
            row[key] = 0;
          }
        });
      } else if (deadsGain < deadsDiff) {
        reducedCount++;
      }
      results.push(row);
    }

    if (includeDkp) {
      await applyFarmRollups(results);
      results.sort((a, b) => b.DKP - a.DKP);
    }

    lastResults = results;
    if (results.length) {
      createResultsGrid(results);
      setExportEnabled(true);
    } else {
      resetResults();
    }
    progressElement.value = 100;
    resultsInfo.textContent = `Calculated ${results.length} rows (skipped ${skippedCount} by the CH25 filter).`;
    if (penalties.size) {
      resultsInfo.textContent += ` Reduced deads gained for ${reducedCount} of ${penalties.size} selected IDs.`;
    }
  }

  async function ensureMinDkpForIds(allIds, df1, df2, map1, map2) {
    const currentSignature = getPowerRangesSignature();
    if (minDkpSignature !== currentSignature) {
      minDkpMap = {};
      minDkpSignature = currentSignature;
      await saveMinDkpMap();
    }
    const toInsert = [];
    for (const gid of allIds) {
      const gidString = String(gid).trim();
      if (gidString === "") continue;
      if (minDkpMap[gidString] !== undefined) continue;

      const findPower = (arr, map) => {
        const row =
          (map && map[gidString]) ||
          arr.find(
            (candidateRow) =>
              String(candidateRow.ID).trim() === gidString &&
              candidateRow.Power != null &&
              candidateRow.Power !== "",
          );
        if (!row) return null;
        const parsedPower = Number(row.Power);
        return Number.isFinite(parsedPower) ? parsedPower : null;
      };
      let power = findPower(df1, map1);
      if (power === null) power = findPower(df2, map2);
      if (power === null) {
        console.warn(
          `[DKP] No Power for ID ${gidString} — skipping min_dkp calculation`,
        );
        continue;
      }
      const percent = getMinDkpPercent(power);
      const minDkp = Math.round(power * percent);
      minDkpMap[gidString] = minDkp;
      toInsert.push({ id: gidString, minDkp });
    }
    if (toInsert.length) await saveMinDkpMap();
  }

  function createResultsGrid(rows) {
    if (!rows || !rows.length) return;
    const element = document.querySelector("#result-table");
    element.style.display = "block";
    const { keys, data } = objectsToRows(rows);
    createSiteTable(element, { columns: keys.map((key) => ({ title: key })), data });
  }

  async function exportSettings() {
    const payload = {
      multipliers,
      power_ranges: powerRanges,
      vacation_list: vacationList,
      min_dkp: minDkpMap,
      min_dkp_signature: minDkpSignature,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const downloadLink = document.createElement("a");
    downloadLink.href = url;
    downloadLink.download = `dkp-settings-${getExportTimestamp()}.json`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.remove();
    URL.revokeObjectURL(url);
  }

  importSettingsButton.addEventListener("click", () => importSettingsFile.click());
  importSettingsFile.addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt);

      if (!parsed || typeof parsed !== "object")
        throw new Error("Invalid file format.");
      if (parsed.multipliers) {
        multipliers = parsed.multipliers;
        await localforage.setItem(KEY_MULTIPLIERS, multipliers);
      }
      if (Array.isArray(parsed.power_ranges)) {
        powerRanges = parsed.power_ranges;
        await localforage.setItem(KEY_POWER_RANGES, powerRanges);
        renderPowerRanges();
      }
      if (Array.isArray(parsed.vacation_list)) {
        vacationList = parsed.vacation_list;
        await localforage.setItem(KEY_VACATION_LIST, vacationList);
      }
      if (parsed.min_dkp && typeof parsed.min_dkp === "object") {
        minDkpMap = parsed.min_dkp;
        minDkpSignature =
          typeof parsed.min_dkp_signature === "string" ? parsed.min_dkp_signature : null;
        await localforage.setItem(KEY_MIN_DKP, minDkpMap);
        await localforage.setItem(KEY_MIN_DKP_SIG, minDkpSignature);
      }
      showToast("Settings imported successfully.");
      populateUIFromMemory();
    } catch (error) {
      console.error(error);
      showToast("Failed to import settings: " + (error.message || error));
    } finally {
      importSettingsFile.value = "";
    }
  });

  async function init() {
    await loadAllFromStorage();

    populateUIFromMemory();
    renderPowerRanges();
    progressElement.value = 0;

    progressElement.value = 0;
    resultsInfo.textContent = "Ready.";
  }

  function populateUIFromMemory() {
    t4Element.value = multipliers.t4 ?? 0;
    t5Element.value = multipliers.t5 ?? 0;
    deadsElement.value = multipliers.deads ?? 0;
    vacationInput.value = (vacationList || []).join(", ");
  }

  saveMultiplierButton.addEventListener("click", saveMultipliers);
  vacationSaveButton.addEventListener("click", saveVacationList);
  vacationClearButton.addEventListener("click", clearVacationList);

  runButton.addEventListener("click", async () => {
    const firstFile = file1Element.files[0];
    const secondFile = file2Element.files[0];
    if (!firstFile || !secondFile) return showToast("Please select both files.");
    if (!/\.xlsx$/i.test(firstFile.name) || !/\.xlsx$/i.test(secondFile.name)) {
      return showToast("Please select .xlsx files only.");
    }
    const penalties = readDeadsPenalties();
    if (!penalties) return;

    const controls = [runButton, dkpToggle, deadsAdjustment, ignoreCityHallElement, file1Element, file2Element];
    controls.forEach((element) => { element.disabled = true; });
    if (dkpToggle.checked) {
      multipliers.t4 = parseFloat(t4Element.value) || 0;
      multipliers.t5 = parseFloat(t5Element.value) || 0;
      multipliers.deads = parseFloat(deadsElement.value) || 0;
    }
    progressElement.value = 2;
    try {
      await calculateResults(firstFile, secondFile, penalties, dkpToggle.checked);
    } catch (error) {
      console.error(error);
      showToast("Error during calculation: " + (error.message || error));
    } finally {
      controls.forEach((element) => { element.disabled = false; });
      progressElement.value = 100;
    }
  });

  exportX.addEventListener("click", () => exportToXlsx(lastResults, "dkp"));
  exportC.addEventListener("click", () => exportToCsv(lastResults, "dkp"));
  exportJ.addEventListener("click", () => exportToJson(lastResults, "dkp"));

  exportSettingsButton.addEventListener("click", exportSettings);
  clearMinButton.addEventListener("click", clearAllMinDkp);

  init().catch((error) => console.error("Init error", error));

})();
