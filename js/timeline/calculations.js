// timelineCalculations


// Daylight saving and the device time zone must never affect KvK times.
const timelineRules = (() => {
  const hour = 3600000;
  const minute = 60000;
  const variants = {standard: "Standard", fixed: "Fixed Pass Opening", rest: "Rest & Recuperate", chapter: "Chapter template"};
  const iso = ms => new Date(ms).toISOString();
  const fieldTime = ms => iso(ms).slice(0, 16);
  function utc(value) {
    if (!value) return NaN;
    const time = Date.parse(value + "Z");
    return Number.isFinite(time) && fieldTime(time) === value ? time : NaN;
  }

  function suggest(catalog, name) {
    const clean = text => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]/g, "");
    const key = clean(name).replace(/^kvk\d*/, "");
    const variant = key.includes("fixedpass") ? "fixed" : key.includes("restrecuperate") ? "rest" : "standard";
    const base = key.replace(/(fixedpassopening|restrecuperate|prekvkinlk|kvk)/g, "");
    const code = Object.keys(catalog).find(id => [clean(id), clean(catalog[id].standard.scenario),
      ...(id === "SoB" ? ["so8"] : [])].includes(base));
    return code ? catalog[code][variant] ?? catalog[code].standard : null;
  }

  function flagStart(template, opening, fortMinutes, enteredStart) {
    if (template.flagStartHours == null) return enteredStart;
    return opening + template.flagStartHours * hour + fortMinutes * minute;
  }

  // Saved templates carry their own offsets. Old schedules are displayed from
  // the saved UTC timestamps and never rebuilt as a side effect of a page load.
  function calculate(template, inputs, overrides = {}) {
    const {lk_opening, fort_minutes, flag_minutes} = inputs;
    const opening = Date.parse(lk_opening);
    if (!Number.isFinite(opening)) throw Error("Enter the LK opening date.");
    if (template.fort && (!Number.isInteger(fort_minutes) || fort_minutes < 120 || fort_minutes > 1440))
      throw Error("Forts must take between 2 and 24 hours.");
    if (template.flags && (!Number.isInteger(flag_minutes) || flag_minutes < 0 || flag_minutes > 2880))
      throw Error("Flags must take between 0 and 48 hours.");
    const fort = opening + (template.fort ? fort_minutes * minute : 0);
    const base = {opening, fort, flags: fort + (template.flags ? flag_minutes * minute : 0)};
    const slots = new Map();
    const relative = template.shifts ?? {};
    function slot(key, name, ms) {
      const shift = relative[key] ?? 0;
      const changed = Object.hasOwn(overrides, key);
      const time = changed ? Date.parse(overrides[key]) : ms + shift * minute;
      slots.set(key, {key, name, original:ms, time, changed, shift});
      return time;
    }
    const series = new Array(template.series.length);
    const times = [];
    // Dependencies always point to earlier definitions. Display order is independent.
    const events = template.events.map((e, i) => {
      let time;
      if (e.series != null && e.occurrence > 0) {
        time = Date.parse(series[e.series].times[e.occurrence]);
      } else {
        const anchor = e.after === "event" ? times[e.parent] : base[e.after];
        if (!Number.isFinite(anchor)) throw Error("Check the dependency for " + e.name + ".");
        const normal = anchor + Math.round(e.hours * 60) * minute;
        if (e.series == null) {
          time = slot("e" + i, e.name, normal);
        } else {
          const s = template.series[e.series];
          const repeat = Array.from({length:s.count}, (_, n) =>
            iso(slot("s" + e.series + "-" + n, s.name + " #" + (n + 1), normal + n * s.everyHours * hour)));
          series[e.series] = {name:s.name, first:repeat[0], count:s.count, everyHours:s.everyHours, times:repeat};
          time = Date.parse(repeat[0]);
        }
      }
      times.push(time);
      return {name:e.name, at:iso(time)};
    });
    events.sort((a,b) => Date.parse(a.at) - Date.parse(b.at));
    const title = template.scenario + " KvK" + (template.variant === "standard" ? "" : " · " + variants[template.variant]);
    let problem = "";
    if ([...slots.values()].some(s => s.time < opening)) problem = "A milestone cannot be before LK opening.";
    for (const s of series) {
      if (s.times.some((at, i) => i && at <= s.times[i-1])) problem = "Keep the " + s.name + " occurrences in chronological order.";
    }
    const result = {schedule:{title, events, series}, slots, problem};
    return template.workbook ? addChapters(template, inputs, result) : result;
  }
  // Reuse the editor's UTC calculation, including pinned dates, repeat edits and dependencies.
  // A chapter's event marks its end. Child events are its unlocks, not extra chapters.
  function addChapters(template, inputs, result) {
    const {schedule, slots} = result;
    const items = [];
    if (template.workbook === "calendar") {
      for (const event of schedule.events) {
        const last = items.at(-1);
        if (last && last.at === event.at) {
          last.name += " / " + event.name;
          last.markers.push(event.name);
        } else items.push({...event, markers:[event.name]});
      }
    } else {
      const byIndex = new Map();
      for (const [i, event] of template.events.entries()) {
        if (!i) continue;
        const key = event.series == null ? "e" + i : "s" + event.series + "-" + event.occurrence;
        const time = iso(slots.get(key).time);
        if (event.objective) {
          const at = items.at(-1)?.until ?? inputs.lk_opening;
          if (Date.parse(time) < Date.parse(at))
            result.problem = "Check the end of " + event.name + ". It cannot precede its start.";
          const chapter = {name:event.name, at, until:time, objective:event.objective, rewards:event.rewards, unlocks:[],
            affectsPasses:event.after === "fort" || event.after === "flags"};
          if (event.notes) chapter.notes = event.notes;
          items.push(chapter);
          byIndex.set(i, chapter);
        } else {
          const chapter = byIndex.get(event.parent) ?? items.findLast(c => c.until <= time) ?? items[0];
          if (!chapter) throw Error("Add a chapter before its unlocks.");
          chapter.unlocks.push({name:event.name, at:time});
        }
      }
      for (const chapter of items) {
        chapter.unlocks.sort((a,b) => a.at.localeCompare(b.at));
        // Keep untimed historical notes in their original positions.
        if (chapter.notes) {
          for (const [position, name] of chapter.notes) chapter.unlocks.splice(position, 0, {name});
          delete chapter.notes;
        }
        const delayed = chapter.unlocks.filter(u => u.at > chapter.until);
        if (template.countdowns && delayed.length === 1) {
          if (/^Pass 4(?: \(Z5\))?$/.test(delayed[0].name))
            chapter.countdown = {target:"Pass 4", action:"Semi-protected"};
          if (delayed[0].name === "Ziggurat Capture")
            chapter.countdown = {target:"The Great Ziggurat", action:"Open for contention"};
        }
      }
    }
    schedule.tracks = [{name:"Lost Kingdom", items}];
    return result;
  }

  // Pinned times belong to a single KvK. Shared versions can only store relative minutes.
  function reusable(template, inputs, overrides) {
    const copy = structuredClone(template);
    delete copy.libraryLabel;
    delete copy.libraryId;
    if (Object.keys(overrides).length) {
      const {slots, problem} = calculate(copy, inputs, overrides);
      if (problem) throw Error(problem);
      copy.shifts ??= {};
      for (const slot of slots.values()) {
        if (slot.changed) copy.shifts[slot.key] = Math.round((slot.time - slot.original) / minute);
      }
    }
    return copy;
  }
  return {variants, iso, utc, fieldTime, suggest, calculate, flagStart, reusable};
})();

export { timelineRules };
