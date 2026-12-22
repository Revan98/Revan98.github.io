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
    const rows = await supabaseFetch(
      `${table}?select=kvk_number,t4,t5,deads,power_ranges&kingdom=eq.${encodeURIComponent(kvkContext.kd)}`,
      { cache: "no-store" },
    );
    if (version !== loadVersion) return;
    const before = byKvk;
    byKvk = new Map(rows.map((row) => [Number(row.kvk_number), row]));
    if (!onChange) return;
    const changed = (kvk) => Array.isArray(before.get(kvk)?.power_ranges) !== configured(kvk) ||
      fields.some((key) => (before.get(kvk) ?? defaults)[key] !== get(kvk)[key]);
    if (changed(Number(kvkContext.kvkNumber)) || configured() !== scoringEnabled) await onChange();
    if ([...before.keys(), ...byKvk.keys()].some(changed)) refreshGovernorScores();
  }

  function message(text, error = false) {
    status.textContent = text;
    status.classList.toggle("error", error);
  }

  function setBusy(value) {
    busy = value;
    openButton.disabled = value;
    for (const control of dialog.querySelectorAll("button, input")) {
      if (control !== closeButton) control.disabled = value;
    }
  }

  function showLogin() {
    isAdmin = false;
    editor.setRanges([]);
    form.hidden = account.hidden = true;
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
      if (!isAdmin) return message("This account cannot change DKP settings.", true);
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
      form.hidden = false;
      message("");
    } catch (error) {
      if (!isAdmin) supabaseSignOut();
      if (!supabaseUser()) showLogin();
      message(error.message, true);
    } finally {
      setBusy(false);
      if (!form.hidden) form.elements.t4.focus();
    }
  }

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
    supabaseSignOut();
    message("");
    showLogin();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || !isAdmin || form.hidden) return;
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
      dialog.close();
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
    document.getElementById("dashboard-settings-title").textContent = `KvK ${kvkContext.kvkNumber} · DKP settings`;
    message("");
    dialog.showModal();
    checkAccess();
  });
  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    isAdmin = false;
    editor.setRanges([]);
    login.hidden = account.hidden = form.hidden = true;
    password.value = "";
  });

  function start(recalculate) {
    onChange = recalculate;
    openButton.disabled = false;
    // Keep an open leaderboard in sync with edits made from another browser.
    const refresh = () => {
      if (document.hidden || dialog.open || busy) return;
      load().catch((error) => console.warn("Could not refresh DKP settings.", error));
    };
    document.addEventListener("visibilitychange", refresh);
    setInterval(refresh, 60000);
  }

  return { get, configured, load, start };
})();
