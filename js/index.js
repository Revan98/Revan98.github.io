// The URL is the single source of navigation state, including Back and Forward.
const selectionHeading = document.getElementById("kvk-heading");
const selectionList = document.getElementById("kvk-list");
const selectionMessage = document.getElementById("kvk-empty");
const selectionBack = document.getElementById("all-kingdoms");
const selectionNames = loadKvkNames();
let pageVersion = 0;

function kingdomBoxHtml({ id, count, latest }, names) {
  const title = expandKvkName(latest.name, latest.kvk_number, names);
  return `
    <a ${selectionCardAttrs(latest.name, names)} href="?kd=${encodeURIComponent(id)}" data-select>
      <div class="kvk-title">Kingdom ${escapeHtml(id)}
        <span class="kvk-badge">${count} ${count === 1 ? "KvK" : "KvKs"}</span>
      </div>
      <div class="latest-season">Latest · ${escapeHtml(title)}</div>
    </a>`;
}

async function renderSelection(moveFocus = false) {
  const version = ++pageVersion;
  let kd, kvk;
  let warning = "";
  try {
    ({ kd, kvk } = readSelection());
  } catch (error) {
    warning = error.message;
  }
  if (kvk) {
    location.replace(`dashboard.html?kd=${encodeURIComponent(kd)}&kvk=${encodeURIComponent(kvk)}`);
    return;
  }

  document.title = kd ? `Kingdom ${kd} · Select KvK` : "Select kingdom";
  selectionHeading.textContent = kd ? `Kingdom ${kd}` : "Select a kingdom";
  document.getElementById("kvk-subheading").hidden = !kd;
  selectionBack.hidden = !kd;
  selectionList.replaceChildren();
  selectionList.classList.toggle("kingdom-list", !kd);
  selectionList.setAttribute("aria-busy", "true");
  selectionMessage.textContent = kd ? "Loading KvKs…" : "Loading kingdoms…";
  if (moveFocus) selectionHeading.focus();

  try {
    const [names, items] = await Promise.all([selectionNames, kd ? listKvks(kd) : listKingdoms()]);
    if (version !== pageVersion) return;
    selectionList.innerHTML = items.map(item =>
      kd ? kvkBoxHtml(kd, item, names) : kingdomBoxHtml(item, names)).join("");
    selectionMessage.textContent = items.length ? warning :
      (kd ? `No KvKs found for kingdom ${kd}.` : "No kingdoms available yet.");
  } catch (error) {
    if (version !== pageVersion) return;
    console.error(error);
    selectionMessage.textContent = `Could not load ${kd ? "KvKs" : "kingdoms"}. Please refresh the page.`;
  } finally {
    if (version === pageVersion) selectionList.removeAttribute("aria-busy");
  }
}

document.addEventListener("click", event => {
  const link = event.target.closest("a[data-select]");
  if (!link || event.defaultPrevented || event.button !== 0 ||
      event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (link.href !== location.href) history.pushState(null, "", link.href);
  renderSelection(true);
});
window.addEventListener("popstate", () => renderSelection(true));
renderSelection();
