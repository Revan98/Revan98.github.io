// Rule edits affect the local draft only. The settings editor owns both save actions.
function createTimelineRuleEditor(get, read, commit) {
  const picker = get("rule"), message = get("rule-error");
  let editing = null;

  function show(view) {
    get("pick-rule").hidden = view !== null;
    get("edit-panel").hidden = view !== "event";
    get("phase-panel").hidden = view !== "phases";
    get("rule-actions").hidden = view === null;
    get("remove").hidden = view !== "event" || !read().template.events[editing];
    message.hidden = true;
    if (view === null) editing = null;
  }

  function refresh(index) {
    const {template} = read();
    show(null);
    picker.replaceChildren(...template.events.slice(1).map((e,i) => new Option(e.name, i+1)));
    picker.parentElement.hidden = get("edit").hidden = !picker.length;
    if (index && index < template.events.length) picker.value = index;
  }

  function setOffset(prefix, hours) {
    const total = Math.round(hours * 60);
    get(prefix+"-d").value = Math.floor(total / 1440);
    get(prefix+"-h").value = Math.floor(total / 60) % 24;
    get(prefix+"-m").value = total % 60;
  }

  function offset(prefix) {
    const [days, hours, minutes] = ["d","h","m"].map(unit => {
      const field = get(prefix + "-" + unit);
      if (!field.validity.valid) throw Error("Enter whole days, 0–23 hours and 0–59 minutes.");
      return field.valueAsNumber;
    });
    return (days * 1440 + hours * 60 + minutes) / 60;
  }

  function required(id, label) {
    const value = get(id).value.trim();
    if (!value) throw Error("Enter " + label + ".");
    return value;
  }

  function repetition() {
    get("recurring").hidden = get("kind").value !== "repeat";
  }
  get("kind").addEventListener("change", repetition);

  function edit(index) {
    const {template:t} = read();
    editing = index;
    const event = t.events[index] ?? {name:"", after:"opening", hours:0};
    const series = t.series[event.series];
    const linked = Boolean(series && event.occurrence);
    const after = get("after");
    after.replaceChildren(new Option("LK opening", "opening"));
    if (t.fort) after.add(new Option("Fort completion", "fort"));
    if (t.flags) after.add(new Option(t.flagStartHours == null ? "LK opening + fort and flag durations" :
      (t.extraFlagOffset ? "Flag chapter start + extra delay" : "Flag completion"), "flags"));
    // Only earlier definitions are offered. This keeps all dependencies acyclic.
    for (let i=1; i<index; i++) after.add(new Option(t.events[i].name, "event:"+i));
    after.value = event.after === "event" ? "event:"+event.parent : event.after;
    get("rule-name").value = event.name;
    get("rule-timing").hidden = linked;
    get("linked").hidden = !linked;
    setOffset("offset", event.hours - (event.after === "flags" ? t.flagStartHours ?? 0 : 0));
    get("kind").value = series ? "repeat" : "once";
    get("track-name").value = series?.name ?? event.name;
    get("interval").value = series?.everyHours ?? 40;
    get("count").value = series?.count ?? 2;
    repetition();
    show("event");
    get("rule-name").focus();
  }

  function phaseFields() {
    get("fort-name-box").hidden = get("dependencies").value === "none";
    get("flag-delay").hidden = get("dependencies").value !== "both";
    get("delay-box").hidden = get("flag-base").value !== "known";
  }
  get("dependencies").addEventListener("change", phaseFields);
  get("flag-base").addEventListener("change", phaseFields);
  get("phases").addEventListener("click", () => {
    const {template:t} = read();
    editing = "phases";
    get("dependencies").value = t.flags ? "both" : t.fort ? "fort" : "none";
    get("fort-name").value = t.fort || "First Steps (20 Forts)";
    get("flag-base").value = t.flags && t.flagStartHours == null ? "manual" : "known";
    setOffset("delay", t.flagStartHours ?? 0);
    phaseFields();
    show("phases");
  });

  function changePhases(template) {
    const next = structuredClone(template);
    const choice = get("dependencies").value;
    next.fort = choice === "none" ? null : required("fort-name", "the fort chronicle name");
    next.flags = choice === "both";
    if (!next.flags) delete next.extraFlagOffset;
    next.flagStartHours = next.flags && get("flag-base").value === "known" ? offset("delay") : null;
    for (const e of next.events) {
      if (e.occurrence > 0) continue;
      if ((e.after === "flags" && !next.flags) || (e.after === "fort" && !next.fort))
        throw Error("Change the dependency of “" + e.name + "” first.");
      if (e.after === "flags" && next.flagStartHours != null && template.flagStartHours != null)
        e.hours += next.flagStartHours - template.flagStartHours;
      if (e.after === "flags" && e.hours < next.flagStartHours)
        throw Error("The flag chapter would start after “" + e.name + "”. Change its offset first.");
    }
    return timelineTemplates.check(next);
  }

  function changeEvent(t) {
    const name = required("rule-name", "an event name");
    if (t.events[editing]?.occurrence > 0) return {event:{name}};
    const [after, parent] = get("after").value.split(":");
    const event = {name, after, hours:offset("offset")};
    if (after === "flags") event.hours += t.flagStartHours ?? 0;
    if (after === "event") event.parent = Number(parent);
    if (get("kind").value === "once") return {event};
    const everyHours = get("interval").valueAsNumber, count = get("count").valueAsNumber;
    if (!Number.isInteger(everyHours) || everyHours < 1 || everyHours > 8760 ||
        !Number.isInteger(count) || count < 2 || count > 100)
      throw Error("Use a whole interval of 1–8,760 hours and 2–100 occurrences.");
    return {event, repeat:{name:get("track-name").value.trim() || name, everyHours, count}};
  }

  function apply(remove) {
    try {
      const {template, overrides} = read();
      if (editing === "phases") return commit(changePhases(template), overrides, Number(picker.value));
      const change = remove ? null : changeEvent(template);
      const old = template.events[editing];
      const next = timelineTemplates.revise(template, overrides, editing, change);
      const cuts = old?.occurrence === 0 && (change?.repeat?.count ?? 0) < template.series[old.series].count;
      if ((cuts || remove) && !confirm(cuts ?
        "Remove the discarded occurrences, their linked milestones and their pinned times from the draft?" :
        "Remove “" + old.name + "” from this draft?")) return;
      commit(next.template, next.overrides, editing);
    } catch (e) {
      message.hidden = false;
      message.textContent = e.message;
    }
  }

  get("edit").addEventListener("click", () => edit(Number(picker.value)));
  get("add").addEventListener("click", () => edit(read().template.events.length));
  get("apply").addEventListener("click", () => apply(false));
  get("remove").addEventListener("click", () => apply(true));
  get("cancel").addEventListener("click", () => show(null));
  return {refresh, pending:() => editing !== null, reset:() => show(null)};
}
