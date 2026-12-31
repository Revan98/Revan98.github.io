let timelineTimer = null;
let timelineRequest = 0;
let disposeTimeline = null;

async function readKvkTimeline(edit = false) {
  const fields = edit ? "*" : "schedule";
  const path = "kvk_timelines?select=" + fields + "&kvk_id=eq." + encodeURIComponent(kvkContext.kvkId);
  const rows = await supabaseFetch(path, { auth: edit, cache: "no-store" });
  return rows[0] ?? null;
}

function displayKvkTimeline(schedule) {
  ++timelineRequest;
  clearTimeout(timelineTimer);
  disposeTimeline?.();
  disposeTimeline = null;
  const root = document.getElementById("timeline");
  root.replaceChildren();
  root.className = "";
  root.hidden = true;
  if (!schedule) return;
  const hasStages = Array.isArray(schedule.tracks) && schedule.tracks.some(t => t.items?.length);
  if (!Array.isArray(schedule.events) || (!schedule.events.length && !hasStages) ||
      schedule.events.some(e => !Number.isFinite(Date.parse(e.at)))) return;
  root.hidden = false;
  disposeTimeline = renderTimeline(root, schedule);
}

// The workbook test is isolated from the read and write paths used by Settings.
function isLocalTimelineHost() {
  return location.protocol === "file:" ||
    /^(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(location.hostname);
}

function isLocalTimeline(number) {
  return isLocalTimelineHost() && String(kvkContext.kd) === "2247" && [1, 2, 3, 6, 7, 8, 9].includes(number);
}

// Load only the requested local file. Concurrent visits share the same request.
const timelinePreviewFiles = new Map();
async function loadTimelineFile(src) {
  if (!timelinePreviewFiles.has(src)) {
    timelinePreviewFiles.set(src, new Promise((resolve, reject) => {
      const file = document.createElement("script");
      file.src = src;
      file.onload = resolve;
      file.onerror = () => {
        timelinePreviewFiles.delete(src);
        reject(new Error("Cannot load " + src));
      };
      document.head.append(file);
    }));
  }
  await timelinePreviewFiles.get(src);
}

async function loadTimelinePreview(number) {
  const recent = number === 9;
  const src = recent ? "js/timelineKvk9.local.js" : "js/timelineHistory.local.js";
  const loaded = recent ? typeof localKvk9Schedule === "function" : typeof localHistoricalSchedule === "function";
  if (!loaded) await loadTimelineFile(src);
  return recent ? localKvk9Schedule() : localHistoricalSchedule(number);
}

async function initTimeline() {
  const request = ++timelineRequest;
  try {
    const number = Number(kvkContext.kvkNumber);
    if (isLocalTimeline(number)) {
      try {
        const preview = await loadTimelinePreview(number);
        if (request === timelineRequest) displayKvkTimeline(preview);
        return;
      } catch (error) {
        console.warn("Local timeline preview unavailable. Loading the saved timeline.", error);
      }
    }
    const row = await readKvkTimeline();
    if (request === timelineRequest) displayKvkTimeline(row?.schedule);
  } catch (error) {
    console.error("Timeline not shown:", error);
  }
}

// A single tooltip lives outside the horizontal scrollers so it cannot be clipped.
function timelineTooltip(signal, date, remaining) {
  const tip = document.createElement("div");
  tip.className = "timeline-tooltip";
  tip.id = "timeline-point-details";
  tip.setAttribute("role", "tooltip");
  tip.hidden = true;
  document.body.append(tip);
  let current = null, locked = false, leaveTimer, paint;

  function close() {
    clearTimeout(leaveTimer);
    current?.removeAttribute("aria-describedby");
    current = null;
    locked = false;
    paint = null;
    tip.hidden = true;
  }
  function delayClose() {
    if (!locked) leaveTimer = setTimeout(close, 150);
  }
  function position() {
    if (!current) return;
    const rect = current.getBoundingClientRect();
    const edge = 10;
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    const below = height - rect.bottom - edge;
    const above = rect.top - edge;
    tip.style.maxHeight = Math.max(80, Math.max(above, below) - 6) + "px";
    const left = Math.min(width - tip.offsetWidth - edge, Math.max(edge, rect.left + rect.width / 2 - tip.offsetWidth / 2));
    const top = above >= tip.offsetHeight + 6 || above > below ? rect.top - tip.offsetHeight - 5 : rect.bottom + 5;
    tip.style.left = left + "px";
    tip.style.top = Math.max(edge, top) + "px";
  }
  function line(label, value, className = "") {
    const row = document.createElement("div");
    row.className = "timeline-tip-line " + className;
    const key = document.createElement("span");
    key.textContent = label;
    const detail = document.createElement("span");
    detail.textContent = value;
    row.append(key, detail);
    tip.append(row);
  }
  function text(tag, value) {
    const node = document.createElement(tag);
    node.textContent = value;
    tip.append(node);
  }
  function details(item) {
    const start = Date.parse(item.at), end = Date.parse(item.until);
    const now = Date.now();
    tip.replaceChildren();
    text("strong", item.name);
    if (item.affectsPasses) text("em", "Completion affects pass opening times.");
    if (item.chapter) text("p", item.chapter);
    if (item.countdown) text("p", item.countdown.target);
    line(item.until ? "Starts" : "Time", date(start));
    if (item.until) line("Ends", date(end));
    if (now < start) line("Starts in", remaining(start - now), "is-countdown");
    else if (now < end) line("Ends in", remaining(end - now), "is-countdown");
    else line("Status", item.until ? "Completed" : "Passed", "is-countdown");
    if (item.objective) text("p", item.objective);
    if (item.rewards) line("Rewards", item.rewards);
    if (item.unlocks?.length) {
      text("small", "Unlocks");
      if (item.countdown) line("Countdown starts", date(end, true));
      for (const unlock of item.unlocks) {
        const label = item.countdown && Date.parse(unlock.at) > end ? item.countdown.action : unlock.name;
        line(label, unlock.at ? date(Date.parse(unlock.at), true) : "");
      }
    }
  }
  function open(button, item) {
    clearTimeout(leaveTimer);
    if (current === button) return;
    close();
    current = button;
    paint = () => { details(item); position(); };
    button.setAttribute("aria-describedby", tip.id);
    tip.hidden = false;
    tip.scrollTop = 0;
    paint();
  }
  function bind(button, item) {
    button.setAttribute("aria-label", item.name + ", " + date(Date.parse(item.at)));
    button.addEventListener("pointerenter", event => {
      if (event.pointerType === "mouse" && !locked) open(button, item);
    });
    button.addEventListener("pointerleave", delayClose);
    button.addEventListener("focus", () => {
      if (button.matches(":focus-visible")) open(button, item);
    });
    button.addEventListener("blur", () => { if (current === button && !locked) close(); });
    button.addEventListener("click", () => {
      if (current === button && locked) return close();
      open(button, item);
      locked = true;
    });
  }
  tip.addEventListener("pointerenter", () => clearTimeout(leaveTimer));
  tip.addEventListener("pointerleave", delayClose);
  document.addEventListener("pointerdown", event => {
    if (current && !current.contains(event.target) && !tip.contains(event.target)) close();
  }, {signal, capture:true});
  document.addEventListener("focusin", event => {
    if (current && !current.contains(event.target) && !tip.contains(event.target)) close();
  }, {signal});
  document.addEventListener("keydown", event => { if (event.key === "Escape") close(); }, {signal});
  document.addEventListener("scroll", event => {
    if (!current || event.target === tip) return;
    if (event.target === current.closest(".timeline-scroll") && current.matches(":focus-visible") && !locked) {
      const rail = event.target.getBoundingClientRect();
      const bounds = current.getBoundingClientRect();
      if (bounds.right > rail.left && bounds.left < rail.right) return position();
    }
    close();
  }, {capture:true, passive:true, signal});
  window.addEventListener("resize", close, {signal});
  signal.addEventListener("abort", () => { close(); tip.remove(); });
  return {bind, refresh:() => paint?.()};
}

// Reuse the two illustrations within the chapter track and in the offline preview.
// All artwork is local. Only the pass label and accessible text come from the schedule.
function installChapterArt(root) {
  root.insertAdjacentHTML("afterbegin", `
    <svg aria-hidden="true" focusable="false" width="0" height="0" style="position:absolute" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="tl-gold" x2=".28" y2="1">
          <stop stop-color="#fff5a2"/><stop offset=".2" stop-color="#ffce21"/>
          <stop offset=".42" stop-color="#ba660d"/><stop offset=".66" stop-color="#ffcb36"/>
          <stop offset=".85" stop-color="#8f4308"/><stop offset="1" stop-color="#ffdf4c"/>
        </linearGradient>
        <linearGradient id="tl-stone" x2="1" y2=".08">
          <stop stop-color="#76521c"/><stop offset=".17" stop-color="#deaa3c"/>
          <stop offset=".4" stop-color="#fae875"/><stop offset=".55" stop-color="#d0a637"/>
          <stop offset=".57" stop-color="#927328"/><stop offset="1" stop-color="#634520"/>
        </linearGradient>
        <linearGradient id="tl-fire" x2="0" y2="1">
          <stop stop-color="#c00437"/><stop offset=".5" stop-color="#ff4c11"/><stop offset=".96" stop-color="#ffe56b"/>
        </linearGradient>
        <radialGradient id="tl-sky" cx=".55" cy=".7" r=".7">
          <stop stop-color="#ffdf39"/><stop offset=".48" stop-color="#ff501b"/>
          <stop offset=".78" stop-color="#bd1027"/><stop offset="1" stop-color="#570b2b"/>
        </radialGradient>
        <radialGradient id="tl-crimson" cx=".4" cy=".27" r=".78">
          <stop stop-color="#ff7845"/><stop offset=".45" stop-color="#ce1725"/><stop offset="1" stop-color="#560722"/>
        </radialGradient>
        <clipPath id="tl-circle"><circle cx="50" cy="50" r="45.5"/></clipPath>
        <g id="tl-rim">
          <circle cx="50" cy="50" r="49" fill="url(#tl-gold)" stroke="#612006" stroke-width="1.5"/>
          <circle cx="50" cy="50" r="45.5" fill="url(#tl-sky)" stroke="#79370d" stroke-width="2"/>
          <path d="M10 26A47 47 0 0 1 77 12" fill="none" stroke="#fff9ae" stroke-width="2.6" stroke-linecap="round"/>
        </g>

        <g id="tl-tower" stroke-linejoin="round">
          <path d="M7 79 11 57 16 28H28L34 77Z" fill="url(#tl-stone)" stroke="#643717" stroke-width="2"/>
          <path d="M13 29 10 17H16V21H20V15H25V21H29V16H33L31 29Z" fill="url(#tl-stone)" stroke="#5b431e" stroke-width="1.6"/>
          <path d="M11 25H32L31 30H12ZM10 49H32L33 54H9ZM6 70H34V76H5Z" fill="url(#tl-gold)" stroke="#72531c"/>
          <path d="M12 25H31M10 49H32M8 70H34M16 31 14 48" stroke="#fff5a3" stroke-width="1.8"/>
          <path d="M19 44 20 34Q22 30 24 34V44ZM18 66 19 58Q22 54 24 58V66Z" fill="#553126"/>
          <path d="M20 43V36M19 65V59" stroke="#fe6726" stroke-width="2"/>
          <path d="M11 33 8 54 12 50 14 52 16 33Z" fill="#ae1020" stroke="#ffce45" stroke-width="1.4"/>
          <path d="M5 74 9 60 17 74 22 69 29 83 11 83Z" fill="#635929"/>
        </g>
        <symbol id="tl-pass-emblem" viewBox="0 0 100 100">
          <use href="#tl-rim"/>
          <g clip-path="url(#tl-circle)">
            <path d="M6 48 32 19 36 42 57 28 91 19 98 77H4Z" fill="#7e1a20"/>
            <path d="M34 10V35" stroke="#4d2216" stroke-width="3"/>
            <path d="M35 10V34" stroke="#fdd45b" stroke-width="1.5"/>
            <path d="M35 10Q44 8 53 13T73 14L64 20 71 26Q57 26 51 21T35 20Z" fill="url(#tl-fire)" stroke="#ffe05a" stroke-width="1.5"/>
            <path d="M22 30H34V25H40V31H47V25H54V31H60V25H67V31H80L82 81H20Z" fill="url(#tl-stone)" stroke="#6b411f" stroke-width="2"/>
            <path d="M29 36H75V42H29Z" fill="#904b17"/>
            <path d="M31 35H70M31 42H70" stroke="#fff598" stroke-width="2.5"/>
            <path d="M29 81V61A21 21 0 0 1 71 61V81H64V61A14 14 0 0 0 36 61V81Z" fill="url(#tl-gold)" stroke="#734119" stroke-width="2"/>
            <path d="M35 81V62A15 15 0 0 1 65 62V81Z" fill="url(#tl-fire)" stroke="#fff284" stroke-width="2"/>
            <path d="M39 54V79M46 48V79M54 48V79M61 54V79M36 58H64M35 67H65M35 75H65" stroke="#5a1420" stroke-width="3"/>
            <path d="M36 56H64M35 65H65" stroke="#ff9454" stroke-width="1.3"/>
            <path d="M44 39 50 35 56 39 50 47Z" fill="#ffd345" stroke="#86451a" stroke-width="1.6"/>
            <path d="M47 40 50 37 53 40 50 44Z" fill="#e82617"/>
            <use href="#tl-tower"/><use href="#tl-tower" transform="translate(100 0) scale(-1 1)"/>
            <path d="M12 77 26 81 21 65 36 78 35 71 48 85 51 75 58 79 65 63 65 76 81 68 75 81 94 72 77 97H21Z" fill="#a70a29"/>
            <path d="M20 80 38 86 31 72 48 83 47 71 57 85 72 72 65 88 86 77 72 98H29Z" fill="url(#tl-fire)"/>
            <path d="M34 88 46 90 43 82 56 91 63 83 61 91Z" fill="#fff49c"/>
          </g>
        </symbol>

        <g id="tl-beast-side" stroke-linejoin="round">
          <path d="M34 45 14 39 9 19 21 28 34 29 35 16 46 28Z" fill="url(#tl-crimson)" stroke="#541027" stroke-width="3"/>
          <path d="M34 38Q11 36 19 9 25 25 42 24Z" fill="url(#tl-gold)" stroke="#4e1224" stroke-width="3"/>
          <path d="M21 19 27 31 33 31Z" fill="#fff29d"/>
          <path d="M37 34 13 43 23 48 9 61 24 60 19 74 41 86 47 56Z" fill="url(#tl-crimson)" stroke="#5b0d1d" stroke-width="2"/>
          <path d="M19 46 39 37 46 50 35 57 26 54Z" fill="#300f22"/>
          <path d="M26 44 44 50 32 52Z" fill="#ffe43c"/>
          <path d="M33 47 41 50 35 50Z" fill="#fffcca"/>
          <path d="M16 42 30 31 45 47 29 39Z" fill="#fff1d2" stroke="#771015" stroke-width="2"/>
          <path d="M19 56 29 54 23 62 35 58 32 67 18 70Z" fill="#fc6716"/>
          <path d="M40 77Q21 71 27 56L42 68Z" fill="#fcf1c7" stroke="#590f23" stroke-width="2"/>
        </g>
        <symbol id="tl-karuak-emblem" viewBox="0 0 100 100">
          <use href="#tl-rim"/>
          <circle cx="50" cy="50" r="44" fill="#2a1122"/>
          <path d="M50 8 61 20 74 22 89 47 73 79 50 94 27 79 11 47 26 22 39 20Z" fill="url(#tl-crimson)"/>
          <use href="#tl-beast-side"/><use href="#tl-beast-side" transform="translate(100 0) scale(-1 1)"/>
          <path d="M38 27 50 13 62 27 50 42Z" fill="url(#tl-gold)" stroke="#671323" stroke-width="2"/>
          <path d="M44 27 50 19 56 27 50 36Z" fill="#dc152c"/>
          <path d="M50 43 61 58 55 65H45L39 58Z" fill="#fa5520" stroke="#620e26" stroke-width="3"/>
          <path d="M39 58 47 60 46 64ZM61 58 53 60 54 64Z" fill="#3c1020"/>
          <path d="M36 69Q50 62 64 69L58 83H42Z" fill="#391122" stroke="#fd9c41" stroke-width="2"/>
          <path d="M39 69 43 79 47 68 50 73 54 68 57 79 61 69Z" fill="#fff2bd"/>
          <path d="M43 83 50 85 57 83 50 92Z" fill="#ffb823"/>
        </symbol>
      </defs>
    </svg>`);
}

function addChapterIcons(button, dot, item, index) {
  const unlocks = Array.isArray(item.unlocks) ? item.unlocks : (item.markers ?? []).map(name => ({name}));
  const gates = unlocks.filter(u => /^Pass\s+\d+\b/i.test(u.name));
  const gate = gates[0];
  const karuak = unlocks.find(u => /^Karuak\b/i.test(u.name));
  const label = button.getAttribute("aria-label");
  button.setAttribute("aria-label", [label, "Stage " + (index + 1), ...gates.map(g => g.name), karuak?.name].filter(Boolean).join(", "));
  if (gate) {
    button.classList.add("has-gate");
    dot.insertAdjacentHTML("beforeend", `
      <svg class="chapter-icon chapter-gate" focusable="false" viewBox="0 0 100 100">
        <use href="#tl-pass-emblem"/>
      </svg>`);
    const caption = document.createElement("span");
    caption.className = "chapter-pass-label";
    caption.setAttribute("aria-hidden", "true");
    caption.textContent = "Pass " + gates.map(g => g.name.match(/\d+/)[0]).join("/");
    button.append(caption);
  }
  if (karuak) {
    button.classList.add("has-karuak");
    dot.insertAdjacentHTML("beforeend", `
      <svg class="chapter-icon chapter-karuak" focusable="false" viewBox="0 0 100 100">
        <use href="#tl-karuak-emblem"/>
      </svg>`);
  }
}

function renderTimeline(root, data) {
  const life = new AbortController();
  const day = 86400000;
  const stamp = new Intl.DateTimeFormat("en-GB", {
    timeZone:"UTC", day:"numeric", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit", hourCycle:"h23"
  });
  const date = (ms, short = false) => (short ? stamp.format(ms).replace(/ \d{4},?/, "") : stamp.format(ms)) + " UTC";
  function remaining(ms) {
    const total = Math.ceil(ms / 60000);
    const hours = Math.floor(total / 60) % 24;
    return (total >= 1440 ? Math.floor(total / 1440) + "d " : "") +
      (hours || total >= 1440 ? hours + "h " : "") + total % 60 + "m";
  }
  const tooltip = timelineTooltip(life.signal, date, remaining);
  function node(parent, tag, className, value) {
    const el = document.createElement(tag);
    el.className = className;
    if (value != null) el.textContent = value;
    parent.append(el);
    return el;
  }

  root.className = "timeline-card";
  if (data.tracks?.length) installChapterArt(root);
  const header = node(root, "div", "timeline-header");
  const title = node(header, "h3", "timeline-title", "Timeline");
  node(title, "span", "timeline-sub", data.title);
  const overall = node(header, "div", "timeline-status");
  overall.id = "timelineStatus";

  const updates = [];
  let start = Infinity, end = -Infinity;
  function track(label, note, items, type) {
    const times = items.map(e => Date.parse(e.at));
    if (!times.length || times.some((t,i) => !Number.isFinite(t) || i && t < times[i-1])) return;
    start = Math.min(start, times[0]);
    const finish = Date.parse(items.at(-1).until) || times.at(-1);
    end = Math.max(end, finish);

    const row = node(root, "div", "timeline-row timeline-" + type);
    const heading = node(row, "div", "timeline-header");
    const name = node(heading, "h4", "timeline-title", label);
    node(name, "span", "timeline-sub", note);
    const status = node(heading, "div", "timeline-status");
    const viewport = node(row, "div", "timeline-scroll");
    const rail = node(viewport, "div", "timeline-track");
    rail.style.setProperty("--count", items.length);
    rail.setAttribute("role", "group");
    rail.setAttribute("aria-label", label);
    if (type === "events") rail.id = "timelineTrack";

    // Keep short chapters tappable. Longer gaps take up the spare space
    // proportionally. The progress within each segment follows its own times.
    const segments = [];
    const buttons = items.map((item, i) => {
      if (i) {
        const bar = node(rail, "div", "timeline-segment");
        // Chapters are a sequence of steps. Repeating events use elapsed time.
        bar.style.flexGrow = type === "chapters" ? 1 : Math.max(1, (times[i] - times[i-1]) / 60000);
        segments.push(bar);
      }
      const button = node(rail, "button", "timeline-point");
      button.type = "button";
      const dot = node(button, "span", "timeline-dot", type === "series" ? i+1 : "");
      dot.setAttribute("aria-hidden", "true");
      tooltip.bind(button, item);
      if (type === "chapters") addChapterIcons(button, dot, item, i);
      return button;
    });
    rail.addEventListener("keydown", event => {
      const current = buttons.indexOf(event.target);
      if (current < 0) return;
      const to = {ArrowLeft:current-1, ArrowRight:current+1, Home:0, End:buttons.length-1}[event.key];
      if (to == null) return;
      event.preventDefault();
      const target = buttons[Math.max(0, Math.min(to, buttons.length-1))];
      buttons[current].tabIndex = -1;
      target.tabIndex = 0;
      target.focus({preventScroll:true});
      const left = target.offsetLeft, right = left + target.offsetWidth;
      if (left < viewport.scrollLeft) viewport.scrollLeft = left;
      else if (right > viewport.scrollLeft + viewport.clientWidth) viewport.scrollLeft = right - viewport.clientWidth;
      tooltip.refresh();
    });

    updates.push((now, first) => {
      const future = times.findIndex(t => t > now);
      const next = future < 0 ? times.length : future;
      const active = next && Date.parse(items[next-1].until) > now ? next - 1 : -1;
      const focus = active >= 0 ? active : Math.min(next, items.length - 1);
      const focused = rail.contains(document.activeElement);
      buttons.forEach((button, i) => {
        button.classList.toggle("is-done", i < next && i !== active);
        button.classList.toggle("is-next", i === (active >= 0 ? active : future));
        if (!focused) button.tabIndex = i === focus ? 0 : -1;
        if (i === active) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      segments.forEach((seg,i) => {
        const fraction = Math.max(0,Math.min(1,(now - times[i])/Math.max(1, times[i+1]-times[i])));
        seg.style.setProperty("--elapsed", fraction * 100 + "%");
      });
      if (active >= 0) {
        status.textContent = items[active].name + " · ends in " + remaining(Date.parse(items[active].until) - now);
      } else if (future >= 0) {
        status.textContent = "Next · " + items[next].name + " in " + remaining(times[next]-now);
      } else status.textContent = "Complete";
      if (first && now > times[0] && now < finish && viewport.scrollWidth > viewport.clientWidth) {
        viewport.scrollLeft = buttons[focus].offsetLeft + (buttons[focus].offsetWidth - viewport.clientWidth) / 2;
      }
    });
  }

  for (const stage of data.tracks ?? []) {
    if (Array.isArray(stage.items)) track(stage.name, stage.items.length + " stages", stage.items, "chapters");
  }

  // Events with an identical UTC time share a single marker and tooltip.
  const groups = [];
  for (const event of [...data.events].sort((a,b) => Date.parse(a.at)-Date.parse(b.at))) {
    const last = groups.at(-1);
    if (last && Date.parse(last.at) === Date.parse(event.at)) {
      last.name += " / " + event.name;
      if (last.chapter !== event.chapter) last.chapter = "";
    } else groups.push({...event});
  }
  if (groups.length) track("Key events", data.events.length + " milestones", groups, "events");

  for (const series of data.series ?? []) {
    const {count, everyHours, first, name} = series;
    if (!Number.isInteger(count) || count < 2 || count > 100 || !Number.isFinite(Date.parse(first)) ||
        !Number.isFinite(everyHours) || everyHours <= 0 ||
        (series.times && (!Array.isArray(series.times) || series.times.length !== count))) continue;
    const regular = i => Date.parse(first) + i * everyHours * 3600000;
    const items = Array.from({length:count}, (_,i) => ({
      name:name + " #" + (i+1), at:series.times ? series.times[i] : new Date(regular(i)).toISOString()
    }));
    const interval = items.every((item,i) => regular(i) === Date.parse(item.at)) ? "every " + everyHours + "h" : "custom times";
    track(name, count + " times · " + interval, items, "series");
  }

  function update(first = false) {
    const now = Date.now();
    overall.textContent = now < start ? "Starts in " + remaining(start - now) : now >= end ? "Schedule complete" :
      "Day " + (Math.floor((now-start)/day)+1) + " of " + (Math.floor((end-start)/day)+1) +
        " · " + Math.floor((now-start)/(end-start)*100) + "%";
    updates.forEach(fn => fn(now, first));
    tooltip.refresh();
    if (now < end) timelineTimer = setTimeout(update, 60000);
  }
  update(true);
  return () => life.abort();
}
