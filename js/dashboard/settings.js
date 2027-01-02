// dashboardSettings
import { supabaseRpc, supabaseFetch, supabaseUser, supabaseSignOut, supabaseSignIn } from "../data/client.js";
import { kvkContext, activePlayerBundle } from "../data/queries.js";
import { createTimelineEditor } from "../timeline/editor.js";
import { closeGovernorModal, refreshGovernorScores } from "./governorModal.js";
import { showToast } from "../shared/common.js";

// Percentages in the editor and database are in percent units (65 means 65%).
function createPowerRangeEditor(root) {
  const rows = root.querySelector(".power-range-rows");
  const addButton = root.querySelector(".power-range-add");
  const formatPower = (value) => value == null ? "" : value.toLocaleString("en-US");

  function readPower(input) {
    const text = input.value.trim();
    if (!text) return null;
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return NaN;
    return Number(text.replaceAll(",", ""));
  }

  function appendRange(range) {
    const row = document.createElement("div");
    row.className = "power-range-row";
    row.innerHTML = `
      <label><span>Min power</span><input class="file" inputmode="numeric" required></label>
      <label><span>Max power</span><input class="file" inputmode="numeric" placeholder="No limit"></label>
      <label><span>Min DKP %</span><input class="file" type="number" min="0" step="any" required></label>
      <button type="button" class="power-range-remove" aria-label="Remove range" title="Remove range">
        <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
      </button>`;
    const [min, max, percent] = row.querySelectorAll("input");
    min.value = formatPower(range.min_power);
    max.value = formatPower(range.max_power);
    percent.value = range.percent ?? "";
    for (const field of [min, max]) {
      field.addEventListener("focus", () => {
        const value = readPower(field);
        if (Number.isSafeInteger(value)) field.value = String(value);
      });
      field.addEventListener("blur", () => {
        const value = readPower(field);
        if (Number.isSafeInteger(value)) field.value = formatPower(value);
      });
    }
    row.querySelector("button").addEventListener("click", () => {
      row.remove();
      addButton.focus();
    });
    rows.append(row);
    return min;
  }

  addButton.addEventListener("click", () => {
    const previous = rows.lastElementChild?.querySelectorAll("input")[1];
    const max = previous ? readPower(previous) : -1;
    const next = Number.isSafeInteger(max) ? max + 1 : null;
    appendRange({ min_power: next }).focus();
  });

  function setRanges(ranges) {
    rows.replaceChildren();
    ranges.forEach(appendRange);
  }

  function readRanges() {
    function invalid(field, message) {
      field.focus();
      throw new Error(message);
    }
    if (!rows.children.length) invalid(addButton, "Add at least one power range.");
    const ranges = Array.from(rows.children, (row) => {
      const [min, max, rate] = row.querySelectorAll("input");
      const low = readPower(min);
      const high = readPower(max);
      if (!Number.isSafeInteger(low)) invalid(min, "Enter a whole number for minimum power.");
      if (high !== null && (!Number.isSafeInteger(high) || high < low)) {
        invalid(max, "Maximum power must be at least the minimum, or blank for no limit.");
      }
      if (!Number.isFinite(rate.valueAsNumber) || rate.valueAsNumber < 0) {
        invalid(rate, "Enter a nonnegative percentage.");
      }
      return { min_power: low, max_power: high, percent: rate.valueAsNumber, min };
    });
    ranges.sort((a, b) => a.min_power - b.min_power);
    for (let i = 1; i < ranges.length; i++) {
      const previous = ranges[i - 1];
      if (previous.max_power === null || ranges[i].min_power <= previous.max_power) {
        invalid(ranges[i].min, `Power ranges overlap at ${formatPower(ranges[i].min_power)}. Both limits are inclusive.`);
      }
    }
    return ranges.map(({ min_power, max_power, percent }) => ({ min_power, max_power, percent }));
  }

  return { setRanges, readRanges };
}


// The complete KvK roster includes governors missing from the current dashboard.
function createVacationEditor(message) {
  const ids = document.getElementById("vac-ids");
  const search = document.getElementById("vac-search");
  const selectedOnly = document.getElementById("vac-selected");
  const count = document.getElementById("vac-count");
  const players = document.getElementById("vac-players");
  const roster = new Map();
  const selected = new Set();
  let original = new Set();
  let revision = null;
  let generation = 0;

  function reset() {
    generation++;
    revision = null;
    original.clear();
    roster.clear();
    selected.clear();
    search.value = ids.value = "";
    selectedOnly.setAttribute("aria-pressed", "false");
    players.replaceChildren();
    count.textContent = "";
  }

  function dirty() {
    return !!ids.value.trim() || original.size !== selected.size || [...original].some(id => !selected.has(id));
  }

  function summary() {
    count.textContent = `${selected.size} on vacation${dirty() ? " · Unsaved" : ""}`;
  }

  function rowFor(player) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "vac-row";
    row.setAttribute("role", "switch");
    row.setAttribute("aria-checked", String(selected.has(player.id)));
    const label = document.createElement("span");
    label.textContent = player.name || "Awaiting import";
    const detail = document.createElement("small");
    detail.textContent = player.id + (player.present ? "" : " · Outside latest snapshot");
    label.append(detail);
    row.append(label);
    row.addEventListener("click", () => {
      if (selected.has(player.id)) selected.delete(player.id);
      else selected.add(player.id);
      row.setAttribute("aria-checked", String(selected.has(player.id)));
      if (selectedOnly.getAttribute("aria-pressed") === "true") render();
      else summary();
      message("");
    });
    return row;
  }

  function render() {
    const filter = search.value.trim().toLowerCase();
    const only = selectedOnly.getAttribute("aria-pressed") === "true";
    const visible = [...roster.values()].filter(player =>
      (!only || selected.has(player.id)) &&
      (!filter || player.id.includes(filter) || player.name?.toLowerCase().includes(filter)));
    visible.sort((a, b) => Number(selected.has(b.id)) - Number(selected.has(a.id)));
    players.replaceChildren(...visible.map(rowFor));
    if (!visible.length) {
      const empty = document.createElement("p");
      empty.textContent = only && !selected.size ? "No governors on vacation." : "No matching governors.";
      players.append(empty);
    }
    players.scrollTop = 0;
    summary();
  }

  async function load() {
    if (revision !== null) return;
    const current = ++generation;
    const data = await supabaseRpc("dashboard_vacation_roster", { p_kvk_id: kvkContext.kvkId }, { auth: true });
    if (current !== generation) return;
    revision = data.revision;
    for (const player of data.players) {
      roster.set(player.id, player);
      if (player.selected) selected.add(player.id);
    }
    original = new Set(selected);
    render();
  }

  function addIds() {
    const list = [...new Set(ids.value.split(/[\s,;]+/).filter(Boolean))];
    if (!list.length) return true;
    if (list.some(id => !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)))) {
      message("Use positive numeric governor IDs. No IDs were added.", true);
      ids.focus();
      return false;
    }
    for (const id of list) {
      if (!roster.has(id)) roster.set(id, { id, name: null, present: false, pasted: true });
      selected.add(id);
    }
    ids.value = search.value = "";
    selectedOnly.setAttribute("aria-pressed", "true");
    message("");
    render();
    return true;
  }

  search.addEventListener("input", render);
  ids.addEventListener("input", summary);
  search.addEventListener("keydown", event => {
    if (event.key === "Enter") event.preventDefault();
  });
  document.getElementById("vac-add").addEventListener("click", addIds);
  selectedOnly.addEventListener("click", () => {
    selectedOnly.setAttribute("aria-pressed", String(selectedOnly.getAttribute("aria-pressed") !== "true"));
    render();
  });
  document.getElementById("vac-clear").addEventListener("click", () => {
    selected.clear();
    ids.value = search.value = "";
    selectedOnly.setAttribute("aria-pressed", "false");
    message("");
    render();
  });

  async function save() {
    if (revision === null || !addIds()) return null;
    const pending = [...selected].filter(id => roster.get(id).pasted);
    if (pending.length && !confirm("These IDs have no stats in this KvK yet. Include them on the vacation list?\n" + pending.join(", "))) return null;
    if (!selected.size && !confirm("Set every governor to NO for all snapshots of this KvK?")) return null;
    message("Saving vacation list…");
    const result = await supabaseRpc("dashboard_save_vacations", {
      p_kvk_id: kvkContext.kvkId,
      p_ids: [...selected],
      p_revision: revision,
    }, { auth: true });
    revision = result.revision;
    for (const id of pending) roster.get(id).pasted = false;
    original = new Set(selected);
    summary();
    return result;
  }

  return { load, save, reset, dirty };
}



const dashboardSettings = (() => {
  const defaults = { t4: 5, t5: 10, deads: 15 };
  const fields = Object.keys(defaults);
  const table = "dashboard_dkp_modifiers";
  const openButton = document.getElementById("dashboard-settings-button");
  const dialog = document.getElementById("dashboard-settings");
  const closeButton = document.getElementById("settings-close");
  const login = document.getElementById("settings-login");
  const email = document.getElementById("settings-email");
  const password = document.getElementById("settings-password");
  const account = document.getElementById("settings-account");
  const signOut = document.getElementById("settings-sign-out");
  const form = document.getElementById("settings-modifiers");
  const ranges = document.getElementById("settings-ranges");
  const editor = createPowerRangeEditor(ranges);
  const status = document.getElementById("settings-status");
  const pages = document.getElementById("settings-pages");
  const scoringTab = document.getElementById("settings-dkp-tab");
  const vacationTab = document.getElementById("settings-vacation-tab");
  const vacationForm = document.getElementById("settings-vacations");
  const vacations = createVacationEditor(message);
  const timelineTab = document.getElementById("settings-timeline-tab");
  const timelineForm = document.getElementById("settings-timeline");
  const timeline = createTimelineEditor(setBusy);
  let scoringDirty = false;
  let revisions = null;
  let byKvk = new Map();
  let loadVersion = 0;
  let isAdmin = false;
  let busy = false;
  let onChange;
  let isScoringEnabled = () => false;

  function get(kvkNumber = kvkContext.kvkNumber) {
    return byKvk.get(Number(kvkNumber)) ?? defaults;
  }

  function configured(kvkNumber) {
    return Array.isArray(get(kvkNumber).power_ranges);
  }

  async function load() {
    const version = ++loadVersion;
    const kingdom = encodeURIComponent(kvkContext.kd);
    const [rows, seasons] = await Promise.all([
      supabaseFetch(`${table}?select=kvk_number,t4,t5,deads,power_ranges&kingdom=eq.${kingdom}`, { cache: "no-store" }),
      supabaseFetch(`kvks?select=id,vacation_revision&kingdom=eq.${kingdom}`, { cache: "no-store" }),
    ]);
    if (version !== loadVersion) return;
    const next = new Map(seasons.map(s => [s.id, s.vacation_revision]));
    const vacationChanged = revisions && next.get(kvkContext.kvkId) !== revisions.get(kvkContext.kvkId);
    const historyChanged = revisions && seasons.some(s => s.vacation_revision !== revisions.get(s.id));
    const before = byKvk;
    byKvk = new Map(rows.map((row) => [Number(row.kvk_number), row]));
    if (!onChange) {
      revisions = next;
      return;
    }
    const changed = (kvk) => Array.isArray(before.get(kvk)?.power_ranges) !== configured(kvk) ||
      fields.some((key) => (before.get(kvk) ?? defaults)[key] !== get(kvk)[key]);
    if (historyChanged && activePlayerBundle) closeGovernorModal();
    if (vacationChanged || changed(Number(kvkContext.kvkNumber)) || configured() !== isScoringEnabled()) {
      await onChange(Boolean(vacationChanged));
    }
    revisions = next;
    if ([...before.keys(), ...byKvk.keys()].some(changed)) refreshGovernorScores();
  }

  function message(text, error = false) {
    status.textContent = text;
    status.classList.toggle("error", error);
  }

  function setBusy(value) {
    busy = value;
    openButton.disabled = value;
    for (const control of dialog.querySelectorAll("button, input, textarea, select")) {
      if (control !== closeButton) control.disabled = value;
    }
  }

  function showLogin() {
    isAdmin = false;
    editor.setRanges([]);
    form.hidden = account.hidden = vacationForm.hidden = pages.hidden = true;
    vacations.reset();
    timeline.reset();
    scoringDirty = false;
    login.hidden = false;
    password.value = "";
    email.focus();
  }

  async function checkAccess() {
    isAdmin = false;
    form.hidden = login.hidden = true;
    if (!supabaseUser()) return showLogin();
    setBusy(true);
    message("Checking your access…");
    try {
      const allowed = await supabaseRpc("is_kvk_admin", {}, { auth: true });
      if (!dialog.open) return;
      isAdmin = allowed === true;
      document.getElementById("settings-user").textContent = supabaseUser().email;
      account.hidden = false;
      if (!isAdmin) return message("This account cannot change KvK settings.", true);
      const timelineOnly = kvkContext.scoring !== "dashboard";
      scoringTab.hidden = vacationTab.hidden = timelineOnly;
      if (timelineOnly) {
        pages.hidden = false;
        await timeline.load();
        if (dialog.open) showSection("timeline");
        return;
      }
      await load();
      if (!dialog.open) return;
      for (const key of fields) form.elements[key].value = get()[key];
      const bands = get().power_ranges ?? await supabaseRpc("dashboard_default_power_ranges", {}, { auth: true });
      if (!dialog.open) return;
      editor.setRanges(bands);
      document.getElementById("range-info").textContent = configured()
        ? "Changed percentages apply only to new governors. Existing minimums stay frozen."
        : "Saving sets each governor’s minimum permanently from their first recorded starting power. Check these ranges before saving.";
      document.getElementById("settings-save").textContent = configured()
        ? "Save and recalculate DKP" : "Save and freeze minimums";
      pages.hidden = false;
      scoringDirty = false;
      showSection("dkp");
    } catch (error) {
      if (!isAdmin) supabaseSignOut();
      if (!supabaseUser()) showLogin();
      message(error.message, true);
    } finally {
      setBusy(false);
      if (!form.hidden) form.elements.t4.focus();
    }
  }

  function showSection(section) {
    for (const [name, tab, panel] of [
      ["dkp", scoringTab, form], ["vacation", vacationTab, vacationForm], ["timeline", timelineTab, timelineForm],
    ]) {
      panel.hidden = section !== name;
      tab.setAttribute("aria-pressed", String(section === name));
    }
    message("");
  }

  timelineTab.addEventListener("click", async () => {
    if (!isAdmin || busy) return;
    setBusy(true);
    message("Loading timeline…");
    try {
      await timeline.load();
      if (dialog.open && isAdmin) showSection("timeline");
    } catch (error) {
      if (!supabaseUser()) showLogin();
      message(error.message, true);
    } finally {
      setBusy(false);
    }
  });

  timelineForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!isAdmin || busy || timelineForm.hidden) return;
    setBusy(true);
    message("Saving timeline…");
    try {
      if (!await timeline.save()) return message("");
      if (scoringDirty) showSection("dkp");
      else if (vacations.dirty()) showSection("vacation");
      else dialog.close();
      showToast("Timeline saved for KvK " + kvkContext.kvkNumber + ".", "success");
    } catch (error) {
      if (!supabaseUser() || /\((401|403)\)/.test(error.message)) {
        supabaseSignOut();
        showLogin();
      }
      message(error.message, true);
    } finally {
      setBusy(false);
    }
  });

  form.addEventListener("input", () => { scoringDirty = true; });
  ranges.addEventListener("click", event => {
    if (event.target.closest("button")) scoringDirty = true;
  });
  scoringTab.addEventListener("click", () => {
    if (isAdmin && !busy && kvkContext.scoring === "dashboard") showSection("dkp");
  });
  vacationTab.addEventListener("click", async () => {
    if (!isAdmin || busy || kvkContext.scoring !== "dashboard") return;
    setBusy(true);
    message("Loading vacation list…");
    try {
      await vacations.load();
      if (dialog.open && isAdmin) showSection("vacation");
    } catch (error) {
      if (!supabaseUser()) showLogin();
      message(error.message, true);
    } finally {
      setBusy(false);
    }
  });

  vacationForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!isAdmin || busy || vacationForm.hidden) return;
    setBusy(true);
    try {
      const result = await vacations.save();
      if (!result) return;
      ++loadVersion;
      try {
        await onChange(true);
        revisions.set(kvkContext.kvkId, result.revision);
      } catch {
        return message("Vacation list saved. Reload the dashboard to see the changes.", true);
      }
      if (scoringDirty) showSection("dkp");
      else if (timeline.dirty()) showSection("timeline");
      else dialog.close();
      showToast(`Vacation list saved for KvK ${kvkContext.kvkNumber}. ${result.count} on vacation.`, "success");
    } catch (error) {
      if (!supabaseUser() || /\((401|403)\)/.test(error.message)) {
        supabaseSignOut();
        showLogin();
      }
      message(error.message, true);
    } finally {
      setBusy(false);
    }
  });

  login.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    message("Signing in…");
    try {
      await supabaseSignIn(email.value.trim(), password.value);
      password.value = "";
    } catch (error) {
      message(error.message, true);
      return;
    } finally {
      setBusy(false);
    }
    if (dialog.open) await checkAccess();
  });

  signOut.addEventListener("click", () => {
    if (!canClose()) return;
    supabaseSignOut();
    message("");
    showLogin();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || !isAdmin || form.hidden || kvkContext.scoring !== "dashboard") return;
    const values = { kingdom: kvkContext.kd, kvk_number: kvkContext.kvkNumber };
    for (const key of fields) {
      const value = form.elements[key].valueAsNumber;
      if (!Number.isFinite(value) || value < 0) {
        return message("Enter a nonnegative number for each modifier.", true);
      }
      values[key] = value;
    }
    try {
      values.power_ranges = editor.readRanges();
    } catch (error) {
      return message(error.message, true);
    }
    const firstSave = !configured();
    setBusy(true);
    message(firstSave ? "Setting minimums…" : "Saving…");
    try {
      const [saved] = await supabaseFetch(`${table}?on_conflict=kingdom,kvk_number`, {
        method: "POST",
        auth: true,
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify(values),
      });
      if (!saved) throw new Error("The new modifiers could not be saved.");
      ++loadVersion;
      byKvk.set(Number(saved.kvk_number), saved);
      try {
        await onChange();
      } catch {
        return message("Settings saved. Reload the dashboard to see the new minimums.", true);
      }
      scoringDirty = false;
      if (vacations.dirty()) showSection("vacation");
      else if (timeline.dirty()) showSection("timeline");
      else dialog.close();
      showToast(firstSave ? "Minimums frozen. DKP is now visible." : "Settings saved. DKP recalculated.", "success");
    } catch (error) {
      if (!supabaseUser() || /\((401|403)\)/.test(error.message)) {
        supabaseSignOut();
        showLogin();
      }
      message(error.message, true);
    } finally {
      setBusy(false);
    }
  });

  openButton.addEventListener("click", () => {
    document.getElementById("dashboard-settings-title").textContent = `KvK ${kvkContext.kvkNumber} · Settings`;
    message("");
    dialog.showModal();
    checkAccess();
  });
  function canClose() {
    return !busy && ((!vacations.dirty() && !scoringDirty && !timeline.dirty()) || confirm("Discard unsaved changes to this KvK?"));
  }
  closeButton.addEventListener("click", () => { if (canClose()) dialog.close(); });
  dialog.addEventListener("cancel", event => { if (!canClose()) event.preventDefault(); });
  dialog.addEventListener("close", () => {
    isAdmin = false;
    editor.setRanges([]);
    vacations.reset();
    timeline.reset();
    scoringDirty = false;
    login.hidden = account.hidden = form.hidden = vacationForm.hidden = pages.hidden = true;
    password.value = "";
  });

  function start(recalculate, getScoringEnabled) {
    onChange = recalculate;
    isScoringEnabled = getScoringEnabled;
    openButton.disabled = false;
    // Keep an open leaderboard in sync with edits made from another browser.
    const refresh = () => {
      if (document.hidden || dialog.open || busy) return;
      load().catch((error) => console.warn("Could not refresh KvK settings.", error));
    };
    document.addEventListener("visibilitychange", refresh);
    setInterval(refresh, 60000);
  }

  return { get, configured, load, start };
})();

export { dashboardSettings };
