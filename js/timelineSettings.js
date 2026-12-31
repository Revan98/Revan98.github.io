function createTimelineEditor(setBusy) {
  const { variants, utc, iso, fieldTime, suggest, calculate, flagStart } = timelineRules;
  const get = id => document.getElementById("tl-" + id);
  const form = document.getElementById("settings-timeline");
  const scenario = get("scenario"), variant = get("variant"), opening = get("opening"), mode = get("mode");
  const preview = get("preview"), summary = get("summary"), error = get("error");
  const minute = 60000;
  let catalog, saved, template, fields, draft, overrides, dirty = false, loaded = false;
  const rows = new Map();

  function timeFields(kind, minHours, maxHours) {
    const box = document.createElement("div");
    box.className = "tl-time";
    const caption = kind === "fort" ? "Forts" : "Flags";
    box.innerHTML = `
      <strong></strong>
      <label class="tl-start" hidden>Flags started · UTC<input class="file" type="datetime-local"></label>
      <div class="tl-duration">
        <input type="number" class="file" aria-label="${caption} hours" min="${minHours}" max="${maxHours}" required> h
        <input type="number" class="file" aria-label="${caption} minutes" min="0" max="59" required> m
      </div>
      <input type="datetime-local" class="file tl-finish" aria-label="${caption} completed at UTC">
      <small></small>`;
    get("chronicles").append(box);
    const [start, hours, minutes, completed] = box.querySelectorAll("input");
    const note = box.querySelector("small");
    function setDuration(value) {
      hours.value = value == null ? "" : Math.floor(value / 60);
      minutes.value = value == null ? "" : value % 60;
    }
    function read(base) {
      const byTime = mode.value === "utc";
      box.querySelector(".tl-duration").hidden = byTime;
      completed.hidden = !byTime;
      start.parentElement.hidden = !byTime || kind !== "flag" || template.flagStartHours != null;
      note.textContent = "";
      if (box.hidden) return null;
      let value;
      if (byTime) {
        // A calendar-only template may need a manually supplied chapter start.
        // Keep the duration while switching modes until that start is available.
        if (start.parentElement.hidden === false && !completed.value && Number.isFinite(base)
            && Number.isFinite(hours.valueAsNumber + minutes.valueAsNumber)) {
          completed.value = fieldTime(base + (hours.valueAsNumber * 60 + minutes.valueAsNumber) * minute);
        }
        value = (utc(completed.value) - base) / minute;
        if (Number.isFinite(base)) setDuration(Number.isInteger(value) && value >= 0 ? value : null);
      } else {
        value = hours.validity.valid && minutes.validity.valid
          ? hours.valueAsNumber * 60 + minutes.valueAsNumber : NaN;
        completed.value = Number.isFinite(base + value) ? fieldTime(base + value * minute) : "";
      }
      if (!Number.isInteger(value) || value < minHours * 60 || value > maxHours * 60) {
        note.textContent = minHours + "–" + maxHours + " hours";
        return NaN;
      }
      note.textContent = byTime ? "Time taken · " + Math.floor(value / 60) + "h " + value % 60 + "m"
        : completed.value ? "Finish · " + completed.value.replace("T", " ") + " UTC" : "";
      return value;
    }
    return {box, start, setDuration, read};
  }

  function buildPreview() {
    rows.clear();
    const main = get("milestones"), repeats = get("repeats");
    main.replaceChildren();
    repeats.replaceChildren();
    function addRow(parent, name, key) {
      const row = document.createElement("div");
      row.className = "tl-slot";
      const label = document.createElement("label");
      label.textContent = name;
      const hint = document.createElement("small");
      hint.className = "tl-offset";
      label.append(hint);
      const input = document.createElement("input");
      input.type = "datetime-local";
      input.className = "file";
      input.dataset.slot = key;
      input.id = "tl-slot-" + key;
      label.htmlFor = input.id;
      const reset = document.createElement("button");
      reset.type = "button";
      reset.className = "shared-style-btn";
      reset.textContent = "Reset";
      reset.setAttribute("aria-label", "Reset " + name);
      reset.addEventListener("click", () => {
        delete overrides[key];
        if (template.shifts) delete template.shifts[key];
        dirty = true;
        update();
      });
      row.append(label, input, reset);
      parent.append(row);
      rows.set(key, {input, reset, row, hint});
    }
    template.events.forEach((event, i) => {
      if (i === 0) return; // LK opening has its own field.
      const key = event.series == null ? "e" + i : "s" + event.series + "-" + event.occurrence;
      addRow(main, event.objective ? event.name + " · ends" : event.name, key);
    });
    template.series.forEach((series, j) => {
      const section = document.createElement("details");
      const head = document.createElement("summary");
      head.textContent = series.name + " · " + series.count + " times · every " + series.everyHours + "h";
      section.append(head);
      for (let i = 0; i < series.count; i++) {
        const key = "s" + j + "-" + i;
        if (!rows.has(key)) addRow(section, series.name + " #" + (i + 1), key);
      }
      repeats.append(section);
    });
  }

  const version = get("version"), library = get("library"), status = get("library-status");
  let records = [], workbooks = [], selected = "", customCode = null;
  const rules = createTimelineRuleEditor(get, () => ({template, overrides}), (next, pins, index) => {
    template = next;
    overrides = pins;
    dirty = true;
    renderDraft(index);
  });
  const selectedRow = () => records.find(r => r.id === selected);
  const sameFamily = (a,b) => a && b && a.code === b.code && a.variant === b.variant;
  const chosenDefault = t => records.find(row => row.is_default && sameFamily(row.definition,t));
  const workbookFor = t => workbooks.find(row => sameFamily(row.definition,t));
  const preferred = t => workbookFor(t) ?? chosenDefault(t);
  const versions = () => timelineTemplates.index([...workbooks, ...records]);
  const tag = row => "v" + row.version + " · " + row.label + (row.is_default ? " (default)" : "");

  function scenarioChoices() {
    const choices = new Map(Object.values(catalog).map(group => [group.standard.code,group.standard.scenario]));
    if (saved) choices.set(saved.template.code,saved.template.scenario);
    const placeholder = new Option("Choose a scenario", "");
    placeholder.disabled = true;
    scenario.replaceChildren(placeholder, ...[...choices].sort((a,b) => a[1].localeCompare(b[1]))
      .map(([code,name]) => new Option(name,code)), new Option("New scenario…", "+"));
  }

  function selectors() {
    const custom = template.code === customCode;
    scenario.value = custom ? "+" : template.code;
    get("new-scenario-box").hidden = !custom;
    const choices = new Set([...Object.keys(catalog[template.code] ?? {}),template.variant]);
    if (saved?.template.code === template.code) choices.add(saved.variant);
    variant.replaceChildren(...[...choices].map(key => new Option(variants[key] || key, key)));
    variant.value = template.variant;
    variant.parentElement.hidden = choices.size < 2;
    version.replaceChildren();
    if (sameFamily(saved?.template,template)) {
      const t = saved.template;
      version.add(new Option("Saved for this KvK · " + (t.libraryLabel || "v" + t.version), "saved"));
    }
    const test = workbookFor(template);
    if (test) version.add(new Option("Workbook · local preview", test.id));
    for (const row of records.filter(row => sameFamily(row.definition,template)))
      version.add(new Option(tag(row),row.id));
    if (selected === "draft") version.add(new Option("Unsaved copy", "draft"));
    version.add(new Option("Start from scratch", "blank"));
    version.value = selected;
    get("version-row").hidden = get("custom").hidden = false;
    get("save-copy").hidden = get("manage").hidden = Boolean(template.workbook);
  }

  function configure(choice, row) {
    selected = choice;
    const restore = choice === "saved";
    const source = restore ? saved.template : row.definition;
    const leavingPreview = template?.workbook && !source.workbook;
    template = structuredClone(timelineTemplates.check(source));
    if (row?.id && !template.workbook) {
      template.libraryLabel = "v" + row.version + " · " + row.label;
      template.libraryId = row.id;
    }
    overrides = restore ? {...saved.overrides} : {};
    if (restore) opening.value = fieldTime(Date.parse(saved.lk_opening));
    mode.value = "duration";
    if (restore || !template.fort || leavingPreview) fields.fort.setDuration(restore ? saved.fort_minutes : null);
    if (restore || !template.flags || leavingPreview) fields.flag.setDuration(restore ? saved.flag_minutes : null);
    if (row?.sample) {
      if (template.fort) fields.fort.setDuration(row.sample.fort);
      if (template.flags) fields.flag.setDuration(row.sample.flags);
    }
    fields.flag.start.value = restore && saved.flag_started_at ? fieldTime(Date.parse(saved.flag_started_at)) : "";
    get("custom").open = false;
    library.hidden = true;
    selectors();
    renderDraft();
  }

  function renderDraft(index) {
    const {fort, flag} = fields;
    get("mode-field").hidden = get("chronicles").hidden = !template.fort;
    fort.box.hidden = !template.fort;
    flag.box.hidden = !template.flags;
    fort.box.querySelector("strong").textContent = template.fort || "";
    flag.box.querySelector("strong").textContent = template.extraFlagOffset
      ? "Siege the Land · extra time" : "Siege the Land (200 Flags)";
    const local = Boolean(template.workbook);
    get("save").textContent = local ? "Preview on dashboard" : "Save for this KvK";
    const help = [];
    if (local) help.push("This local preview lasts until reload. Saved timelines and the library stay unchanged.");
    if (template.workbook === "calendar") help.push("This workbook lists unlocks without chapter descriptions.");
    if (!template.fort) help.push("This version uses fixed opening times.");
    if (template.extraFlagOffset) help.push("The calendar includes a 48-hour flag chapter. Enter only the additional delay, or 0 h 0 m for none.");
    if (template.flags && template.flagStartHours == null) help.push("In UTC mode, enter both the flag start and finish.");
    if (selected === "saved") help.push("You are editing this KvK’s own copy. Library changes won’t affect it.");
    get("help").hidden = !help.length;
    get("help").textContent = help.join(" ");
    rules.refresh(index);
    buildPreview();
    update();
  }

  function update(active) {
    draft = null;
    summary.textContent = "";
    let showPreview = false;
    error.hidden = true;
    const absolute = mode.value === "utc";
    const start = utc(opening.value);
    const fort = fields.fort.read(start);
    const manual = template.flags && template.flagStartHours == null;
    const flagBase = flagStart(template, start, fort, utc(fields.flag.start.value));
    // These workbooks add the entered delay after an existing 48-hour chapter.
    const included = template.workbook && template.extraFlagOffset ? 48 * 60 * minute : 0;
    const flag = fields.flag.read(flagBase + included);
    try {
      if (!Number.isFinite(start)) throw Error("Enter LK opening in UTC to preview the schedule.");
      if (manual && absolute && !(flagBase >= start + fort * minute)) throw Error("Enter the flag start time after fort completion.");
      const inputs = {
        lk_opening: iso(start), fort_minutes: fort, flag_minutes: flag,
        flag_started_at: manual && Number.isFinite(flagBase) ? iso(flagBase) : null,
      };
      const compute = template.workbook ? timelineWorkbooks.calculate : calculate;
      const {schedule, slots, problem} = compute(template, inputs, overrides);
      showPreview = true;
      // Preserve focus while editing. CSS orders the preview by the actual UTC date.
      const ordered = [...slots.values()].sort((a, b) => a.time - b.time);
      const positions = new Map(ordered.map((s,i) => [s.key, i]));
      for (const [key, {input, row, reset, hint}] of rows) {
        const slot = slots.get(key);
        row.style.order = String(positions.get(key));
        hint.textContent = slot.changed ? "Pinned UTC" : slot.shift ?
          "Version offset " + (slot.shift > 0 ? "+" : "−") + Math.floor(Math.abs(slot.shift)/60) + "h " + Math.abs(slot.shift)%60 + "m" : "";
        if (input !== active) input.value = fieldTime(slot.time);
        row.classList.toggle("tl-pinned", slot.changed || Boolean(slot.shift));
        reset.hidden = !slot.changed && !slot.shift && input.value !== "";
        input.setAttribute("aria-invalid", String(!input.value || slot.time < start));
      }
      if (problem) throw Error(problem);
      if ([...rows.values()].some(r => !r.input.value)) throw Error("Complete the edited time or use Reset.");
      const count = Object.keys(overrides).length;
      const total = schedule.tracks?.[0]?.items.length;
      summary.textContent = (total ? total + " stages" : schedule.events.length + " milestones") + " · " + count + " pinned";
      draft = { ...inputs, template, overrides, schedule, scenario:template.code,
        variant:template.variant, template_version:template.version };
    } catch (e) {
      error.hidden = false;
      error.textContent = e.message;
    } finally {
      preview.hidden = !showPreview;
    }
  }

  form.addEventListener("input", event => {
    const el = event.target;
    if (!loaded || [scenario, variant, version].includes(el) || el.closest("#tl-custom, #tl-library")) return;
    if (el !== mode) dirty = true;
    if (!template) return;
    if (el === get("new-scenario")) template.scenario = el.value.trim();
    const key = el.dataset.slot;
    if (key && Number.isFinite(utc(el.value))) overrides[key] = iso(utc(el.value));
    update(el);
  });
  form.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.target.tagName === "INPUT") event.preventDefault();
  });

  function changeTemplate(event) {
    if (!loaded) return;
    if (template && (dirty || rules.pending() || Object.keys(overrides).length) &&
        !confirm("Switch versions? Unsaved edits and pinned times in this draft will be replaced.")) {
      selectors();
      return;
    }
    const el = event.target;
    const code = scenario.value;
    const group = catalog[code];
    const variantKey = el === scenario ? "standard" : variant.value;
    const base = group?.[variantKey] ?? (code === saved?.scenario ? saved.template : template);
    if (el === scenario && code === "+") {
      customCode = "custom-" + crypto.randomUUID().replaceAll("-", "");
      get("new-scenario").value = "";
      configure("blank", {definition:timelineTemplates.blank({code:customCode,scenario:"New scenario",variant:"standard",version:1})});
      template.scenario = "";
      get("new-scenario").focus();
      update();
    } else if (el === version && version.value === "blank") {
      configure("blank", {definition:timelineTemplates.blank(base)});
    } else if ((el === version && version.value === "saved") ||
               (el !== version && code === saved?.scenario && (!group || saved.variant === variantKey || el === scenario))) {
      configure("saved");
    } else {
      const row = el === version ? [...workbooks, ...records].find(r => r.id === version.value) : preferred(base);
      configure(row.id, row);
    }
    dirty = selected !== "saved";
  }
  for (const el of [scenario,variant,version]) el.addEventListener("change", changeTemplate);

  function ready() {
    if (rules.pending()) {
      get("custom").open = true;
      get("rule-actions").scrollIntoView?.({block:"center"});
      throw Error("Apply or cancel the pending rule changes first.");
    }
    if (!template.scenario.trim()) throw Error("Enter a scenario name.");
    if (template.events.length < 2) throw Error("Add at least one event after LK opening.");
    timelineTemplates.check(template);
  }

  const toggle = get("default");
  toggle.addEventListener("click", () => toggle.setAttribute("aria-checked", String(toggle.getAttribute("aria-checked") !== "true")));
  function manage(copy) {
    if (!template || template.workbook) return;
    const row = selectedRow();
    library.hidden = false;
    get("version-name").value = copy ? "" : row?.label ?? "";
    get("replace").hidden = copy || !row;
    get("delete").hidden = copy || !row || row.is_default;
    toggle.hidden = !chosenDefault(template);
    toggle.setAttribute("aria-checked", "false");
    status.classList.remove("tl-warning");
    status.textContent = copy ? "Choose a unique name for this version." :
      !row ? "Choose a library version above to update or delete it." :
      row.is_default ? "This is the default. Make another version the default before deleting this one." : "";
    if (!get("version-name").disabled) get("version-name").focus();
  }
  get("manage").addEventListener("click", () => manage(false));
  get("save-copy").addEventListener("click", () => manage(true));
  get("dismiss").addEventListener("click", () => { library.hidden = true; });

  async function persist(action) {
    const row = action === "create" ? null : selectedRow();
    const label = get("version-name").value.trim();
    const promote = toggle.getAttribute("aria-checked") === "true";
    status.classList.remove("tl-warning");
    try {
      if (!template || template.workbook || !loaded || (action !== "create" && !row)) return;
      if (rules.pending()) throw Error("Apply or cancel the pending rule changes first.");
      let definition = null;
      if (action !== "delete") {
        ready();
        if (!label) throw Error("Enter a version name.");
        if (!draft && (Object.keys(overrides).length || !preview.hidden))
          throw Error(error.textContent || "Complete the schedule to convert pinned dates to relative offsets.");
        definition = timelineTemplates.check(timelineRules.reusable(template,draft,overrides));
      }
      if (row && !confirm((action === "delete" ? "Delete " : "Update ") + tag(row) +
          " in the library? Previously saved KvKs will keep their own copies.")) return;
      setBusy(true);
      status.textContent = "Saving…";
      const result = await timelineTemplates.write(action,row,label,definition,promote);
      records = records.filter(r => r.id !== result.id);
      if (action === "delete") {
        selected = "draft";
        delete template.libraryId;
        delete template.libraryLabel;
      } else {
        if (result.is_default) for (const r of records) {
          if (r.is_default && sameFamily(r.definition,result.definition)) {
            r.is_default = false;
            r.revision++;
          }
        }
        records.unshift(result);
        selected = result.id;
        customCode = null;
        template = structuredClone(result.definition);
        template.libraryLabel = "v" + result.version + " · " + result.label;
        template.libraryId = result.id;
        overrides = {};
      }
      catalog = versions();
      scenarioChoices();
      selectors();
      if (action !== "delete") renderDraft();
      else update();
      manage(false);
      status.textContent = (action === "delete" ? "Version deleted. The draft is still open." :
        "Saved " + tag(result) + ".") + " This KvK is unchanged.";
    } catch (e) {
      status.textContent = e.message;
      status.classList.add("tl-warning");
    } finally {
      setBusy(false);
    }
  }
  for (const [id,action] of [["create","create"], ["replace","update"], ["delete","delete"]])
    get(id).addEventListener("click", () => persist(action));

  async function load() {
    if (loaded) return;
    const [libraryRows, record] = await Promise.all([timelineTemplates.list(), readKvkTimeline(true)]);
    // The test templates are opt-in for already saved KvKs and are never library records.
    workbooks = [];
    if (isLocalTimelineHost()) {
      try {
        if (typeof timelineWorkbooks === "undefined") await loadTimelineFile("js/timelineWorkbooks.local.js");
        workbooks = timelineWorkbooks.list().map(row => ({...row, is_default:true}));
      } catch (e) {
        console.warn("Local workbook previews unavailable.", e);
      }
    }
    records = libraryRows;
    catalog = versions();
    saved = record;
    scenarioChoices();
    get("chronicles").replaceChildren();
    fields = {fort:timeFields("fort", 2, 24), flag:timeFields("flag", 0, 48)};
    const row = !saved && preferred(suggest(catalog, kvkContext.kvkName));
    opening.value = "";
    get("new-scenario-box").hidden = library.hidden = true;
    if (saved) configure("saved");
    else if (row) configure(row.id, row);
    else {
      template = null;
      overrides = {};
      scenario.value = "";
      variant.parentElement.hidden = get("help").hidden = get("mode-field").hidden = true;
      get("version-row").hidden = get("custom").hidden = get("save-copy").hidden = true;
      get("chronicles").hidden = error.hidden = preview.hidden = true;
      summary.textContent = "Choose a scenario to begin.";
    }
    loaded = true;
  }

  async function save() {
    if (!loaded || !template) throw Error("Choose a timeline scenario.");
    ready();
    if (!draft) throw Error(error.textContent || "Check the timeline inputs.");
    if (template.workbook) {
      displayKvkTimeline(draft.schedule);
      dirty = false;
      return "preview";
    }
    if (saved && selected !== "saved"
        && !confirm("Replace the saved timeline for this KvK with the selected template?")) return false;
    const id = kvkContext.kvkId;
    const path = saved ? "kvk_timelines?kvk_id=eq." + id + "&revision=eq." + saved.revision : "kvk_timelines";
    const body = { ...draft, kvk_id:id, revision:(saved?.revision ?? 0) + 1 };
    if (saved) body.updated_at = new Date().toISOString();
    let result;
    try {
      result = await supabaseFetch(path, { auth:true, method:saved ? "PATCH" : "POST",
        headers:{ Prefer:"return=representation" }, body:JSON.stringify(body) });
    } catch (e) {
      if (!e.message.includes("(409)")) throw e;
    }
    if (!result?.[0]) throw Error("Another admin saved this timeline. Close settings and reopen it to load the latest version.");
    saved = result[0];
    dirty = false;
    configure("saved");
    displayKvkTimeline(saved.schedule);
    return true;
  }

  function reset() {
    rules.reset();
    records = [];
    workbooks = [];
    get("save").textContent = "Save for this KvK";
    get("manage").hidden = false;
    customCode = null;
    selected = "";
    loaded = dirty = false;
    draft = template = saved = null;
    rows.clear();
    form.hidden = true;
  }
  return {load, save, reset, isPreview:() => Boolean(template?.workbook), dirty:() => dirty || rules.pending()};
}
