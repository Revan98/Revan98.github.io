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

