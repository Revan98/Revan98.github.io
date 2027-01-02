// timelineTemplates
import { supabaseFetch, supabaseRpc } from "../data/client.js";

// The library is administrative only. Public dashboards read the saved schedule.
const timelineTemplates = (() => {
  function check(t) {
    const name = s => typeof s === "string" && s.trim() && s.length <= 100;
    const valid = value => { if (!value) throw Error("Invalid timeline rule. Check event names, durations and dependencies."); };
    valid(name(t.scenario) && name(t.code) && name(t.variant) && Number.isInteger(t.version));
    valid(Array.isArray(t.events) && t.events.length >= 1 && t.events.length <= 150);
    valid(Array.isArray(t.series) && t.series.length <= 10);
    valid(t.events[0].after === "opening" && t.events[0].hours === 0 && t.events[0].series == null);
    valid(!t.flags || t.fort);
    valid(t.flagStartHours == null || (Number.isFinite(t.flagStartHours) && t.flagStartHours >= 0));
    const seen = new Set();
    t.events.forEach((event, i) => {
      valid(name(event.name) && Number.isFinite(event.hours) && event.hours >= 0 && event.hours <= 24000);
      valid((event.series != null && event.occurrence > 0) || event.after === "opening" || (event.after === "fort" && t.fort) ||
        (event.after === "flags" && t.flags) || (event.after === "event" &&
          Number.isInteger(event.parent) && event.parent >= 0 && event.parent < i));
      if (event.series != null) {
        const s = t.series[event.series];
        valid(Number.isInteger(event.series) && s && Number.isInteger(event.occurrence) &&
          event.occurrence >= 0 && event.occurrence < s.count && (event.occurrence ? s.first < i : s.first === i));
        const key = event.series + "-" + event.occurrence;
        valid(!seen.has(key));
        seen.add(key);
      }
    });
    t.series.forEach((s, j) => {
      valid(name(s.name) && Number.isInteger(s.first) && t.events[s.first]?.series === j &&
        t.events[s.first].occurrence === 0 && Number.isInteger(s.everyHours) && s.everyHours >= 1 &&
        s.everyHours <= 8760 && Number.isInteger(s.count) && s.count >= 2 && s.count <= 100);
    });
    for (const shift of Object.values(t.shifts ?? {})) valid(Number.isSafeInteger(shift) && Math.abs(shift) <= 1440000);
    return t;
  }

  function index(records) {
    const catalog = Object.create(null);
    for (const row of records) {
      if (!row.is_default) continue;
      const t = check(row.definition);
      (catalog[t.code] ??= Object.create(null))[t.variant] = t;
    }
    return catalog;
  }

  function blank(base) {
    return {code:base.code, scenario:base.scenario, variant:base.variant, version:base.version,
      fort:null, flags:false, flagStartHours:null, events:[{name:"LK Opening", hours:0, after:"opening"}], series:[]};
  }

  // The original format identifies dates by event and series indexes. Map pins,
  // offsets, linked occurrences and event parents together on every structural edit.
  function revise(source, pins, index, change) {
    const next = structuredClone(source);
    const old = source.events[index];
    const track = old?.series;
    const first = track != null && old.occurrence === 0;
    const linked = track != null && !first;
    const keepTrack = Boolean(change?.repeat);
    const removeTrack = first && !keepTrack;
    const cutting = first && (change?.repeat?.count ?? 0) < source.series[track].count;
    const removed = new Set();
    if (index === 0 || !change && !old) throw Error("LK opening is the timeline anchor.");
    if (!change) removed.add(index);
    if (cutting) source.events.forEach((e,i) => {
      if (e.series === track && e.occurrence > 0 && e.occurrence >= (change?.repeat?.count ?? 0)) removed.add(i);
    });
    if (change) {
      if (linked) next.events[index].name = change.event.name;
      else {
        const event = { ...change.event };
        if (old?.objective) {
          event.objective = old.objective;
          if (old.rewards) event.rewards = old.rewards;
          if (old.notes) event.notes = old.notes;
        }
        if (keepTrack) {
          const j = first ? track : next.series.length;
          event.series = j;
          event.occurrence = 0;
          next.series[j] = {...change.repeat, first:index};
        }
        next.events[index] = event;
      }
    }
    if (removeTrack) next.series.splice(track,1);
    const remap = new Map();
    next.events = next.events.filter((e,i) => {
      if (removed.has(i)) return false;
      remap.set(i, remap.size);
      return true;
    });
    for (const e of next.events) {
      if (e.after === "event") {
        if (!remap.has(e.parent)) throw Error("Change the dependency of “" + e.name + "” first.");
        e.parent = remap.get(e.parent);
      }
      if (removeTrack && e.series > track) e.series--;
    }
    for (const s of next.series) s.first = remap.get(s.first);
    function transfer(values) {
      const result = {};
      function put(key, target) {
        if (Object.hasOwn(values, key)) result[target] = values[key];
      }
      for (const [i,n] of remap) {
        if (!source.events[i] || source.events[i].series != null) continue;
        const j = next.events[n].series;
        put("e"+i, j == null ? "e"+n : "s"+j+"-0");
      }
      source.series.forEach((s,j) => {
        if (!remap.has(s.first)) return;
        const n = remap.get(s.first), dest = next.events[n].series;
        if (dest == null) put("s"+j+"-0", "e"+n);
        else for (let k=0;k<Math.min(s.count,next.series[dest].count);k++)
          put("s"+j+"-"+k, "s"+dest+"-"+k);
      });
      return result;
    }
    next.shifts = transfer(source.shifts ?? {});
    return {template:check(next), overrides:transfer(pins), removed:removed.size};
  }

  async function list() {
    return supabaseFetch("kvk_timeline_templates?select=id,scenario,variant,version,label,definition,is_default,revision&retired_at=is.null&order=version.desc", {auth:true,cache:"no-store"});
  }

  async function write(action, record, label, definition, promote) {
    const result = await supabaseRpc("edit_kvk_timeline_template", {
      p_action:action, p_id:record?.id ?? null, p_revision:record?.revision ?? null,
      p_label:label, p_definition:definition, p_default:promote,
    }, {auth:true});
    const row = Array.isArray(result) ? result[0] : result;
    if (!row?.id) throw Error("Reopen settings to check the latest template version.");
    return row;
  }

  return {check, index, blank, revise, list, write};
})();

export { timelineTemplates };
