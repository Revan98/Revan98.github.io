const SEEN_KEY = "rok_dashboard_governor_tour_v1";
const STEPS = [
  {
    selector: ".gov-name-link",
    title: "Open governor history",
    text: "Select a governor’s name to open their history and charts.",
    action: "Next",
  },
  {
    selector: ".gov-id",
    title: "Copy the governor ID",
    text: "Select the ID below the name to copy it to your clipboard.",
    action: "Done",
  },
];

function createTableTour(getRoot) {
  const dialog = document.getElementById("dashboard-tour");
  const spotlight = document.getElementById("dashboard-tour-spotlight");
  const panel = document.getElementById("dashboard-tour-panel");
  const title = document.getElementById("dashboard-tour-title");
  const description = document.getElementById("dashboard-tour-description");
  const progress = document.getElementById("dashboard-tour-progress");
  const next = document.getElementById("dashboard-tour-next");
  const back = document.getElementById("dashboard-tour-back");
  const skip = document.getElementById("dashboard-tour-skip");
  let stack = null;
  let step = 0;
  let starting = false;
  let seen = false;
  let frame = 0;
  let previousOverflow = "";
  let returnFocus = null;

  function alreadySeen() {
    try { return seen || localStorage.getItem(SEEN_KEY) === "yes"; }
    catch { return seen; }
  }

  function remember() {
    seen = true;
    try { localStorage.setItem(SEEN_KEY, "yes"); } catch { /* Storage may be unavailable. */ }
  }

  function firstGovernor() {
    const root = getRoot();
    if (!root) return null;
    const names = [...root.querySelectorAll(".gov-name-link")].filter(element => {
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && element.closest(".gov-name-stack")?.querySelector(".gov-id");
    });
    names.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    const headerBottom = document.getElementById("navbar")?.getBoundingClientRect().bottom ?? 0;
    const visible = names.find(element => {
      const rect = element.getBoundingClientRect();
      return rect.bottom > headerBottom && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
    });
    return (visible ?? names[0])?.closest(".gov-name-stack") ?? null;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(value, Math.max(min, max)));
  }

  function position() {
    frame = 0;
    if (!dialog.open) return;
    const target = stack?.querySelector(STEPS[step].selector);
    if (!target?.isConnected) {
      dialog.close();
      return;
    }
    const rect = target.getBoundingClientRect();
    const width = dialog.clientWidth;
    const height = dialog.clientHeight;
    const padding = 5;
    Object.assign(spotlight.style, {
      left: (rect.left - padding) + "px",
      top: (rect.top - padding) + "px",
      width: (rect.width + padding * 2) + "px",
      height: (rect.height + padding * 2) + "px",
    });
    const panelWidth = panel.offsetWidth;
    const panelHeight = panel.offsetHeight;
    const gap = 16;
    const edge = 12;
    let left;
    let top;
    if (rect.right + gap + panelWidth <= width - edge) {
      left = rect.right + gap;
      top = rect.top + rect.height / 2 - panelHeight / 2;
    } else if (rect.left - gap - panelWidth >= edge) {
      left = rect.left - gap - panelWidth;
      top = rect.top + rect.height / 2 - panelHeight / 2;
    } else {
      left = rect.left + rect.width / 2 - panelWidth / 2;
      top = rect.bottom + gap + panelHeight <= height - edge
        ? rect.bottom + gap : rect.top - gap - panelHeight;
    }
    panel.style.left = clamp(left, edge, width - panelWidth - edge) + "px";
    panel.style.top = clamp(top, edge, height - panelHeight - edge) + "px";
  }

  function schedulePosition() {
    if (dialog.open && !frame) frame = requestAnimationFrame(position);
  }

  function showStep(index) {
    step = index;
    const current = STEPS[step];
    title.textContent = current.title;
    description.textContent = current.text;
    progress.textContent = "Step " + (step + 1) + " of " + STEPS.length;
    next.textContent = current.action;
    back.hidden = step === 0;
    position();
    next.focus({ preventScroll: true });
  }

  async function start({ automatic = false } = {}) {
    if (dialog.open || starting) return true;
    if (automatic && (alreadySeen() || document.hidden || document.querySelector("dialog[open]"))) return false;
    starting = true;
    try {
      // The grid may render its first rows after the dashboard becomes visible.
      let candidate = null;
      for (let attempt = 0; attempt < 60 && !candidate; attempt++) {
        candidate = firstGovernor();
        if (!candidate) await new Promise(resolve => requestAnimationFrame(resolve));
      }
      if (!candidate?.isConnected || dialog.open || (automatic && alreadySeen())) return false;
      stack = candidate;
      returnFocus = automatic ? null : document.activeElement;
      stack.querySelector(".gov-name-link").scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      previousOverflow = document.body.style.overflow;
      dialog.showModal();
      document.body.style.overflow = "hidden";
      showStep(0);
      window.addEventListener("resize", schedulePosition);
      window.addEventListener("scroll", schedulePosition, true);
      return true;
    } finally {
      starting = false;
    }
  }

  next.addEventListener("click", () => {
    if (step < STEPS.length - 1) showStep(step + 1);
    else dialog.close();
  });
  back.addEventListener("click", () => showStep(Math.max(0, step - 1)));
  skip.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    remember();
    document.body.style.overflow = previousOverflow;
    window.removeEventListener("resize", schedulePosition);
    window.removeEventListener("scroll", schedulePosition, true);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    stack = null;
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  });

  return { start };
}

export { createTableTour };

