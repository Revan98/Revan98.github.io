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
    if (vacationChanged || changed(Number(kvkContext.kvkNumber)) || configured() !== scoringEnabled) {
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
    message(timeline.isPreview() ? "Preparing local preview…" : "Saving timeline…");
    try {
      const result = await timeline.save();
      if (!result) return message("");
      if (scoringDirty) showSection("dkp");
      else if (vacations.dirty()) showSection("vacation");
      else dialog.close();
      showToast(result === "preview" ? "Local preview applied until reload." :
        "Timeline saved for KvK " + kvkContext.kvkNumber + ".", "success");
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

  function start(recalculate) {
    onChange = recalculate;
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
