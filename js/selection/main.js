import { hasKvkAcclaim } from "../shared/kvkFeatures.js";
// selection
import "../shared/common.js";
import "../data/config.js";
import "../data/client.js";
import "../data/queries.js";
import { formatCompact, formatNumber, escapeHtml } from "../shared/common.js";
import { readSelection, listKvks, listKingdoms } from "../data/queries.js";

async function loadKvkNames() {
  try {
    const response = await fetch("data/kvknames.json");
    const raw = await response.json();
    const out = {};
    for (const [abbr, skin] of Object.entries(raw.skins || {})) {
      out[abbr.toLowerCase()] = skin;
      if (skin.img && !(skin.img in out)) out[skin.img.toLowerCase()] = skin;
    }
    return out;
  } catch (event) {
    console.error("Failed to load kvknames.json:", event);
    return {};
  }
}

function findKvkSkin(rawName, names) {
  if (!rawName || !rawName.trim()) return null;
  const lastToken = rawName.trim().split(/[\s_]+/).pop();
  if (!lastToken || /^kvk\d*$/i.test(lastToken)) return null;
  return names[lastToken.toLowerCase()] || null;
}

function expandKvkName(rawName, kvkNumber, names) {
  const numberLabel = `KvK ${kvkNumber}`;
  const skin = findKvkSkin(rawName, names);
  if (skin) return `${numberLabel} ${skin.name}`;
  if (!rawName || !rawName.trim() || /^kvk$/i.test(rawName.trim())) return numberLabel;
  const lastToken = rawName.trim().split(/[\s_]+/).pop();
  if (!lastToken || /^kvk\d*$/i.test(lastToken)) return numberLabel;
  return rawName;
}

function formatTotal(total) {
  return Number(total) > 0 ? formatCompact(total) : "—";
}

function statHtml(label, value) {
  return `
    <div class="kvk-stat" title="${formatNumber(value)}">
      <span class="kvk-stat-label">${label}</span>
      <span class="kvk-stat-value">${formatTotal(value)}</span>
    </div>`;
}

function selectionCardAttrs(name, names) {
  const skin = findKvkSkin(name, names);
  const backgroundStyle = skin && skin.img
    ? ` style="--kvk-bg: url('${new URL(`icons/kvks/${encodeURIComponent(skin.img)}.webp`, document.baseURI).href}')"`
    : "";
  return `class="kingdom-box kvk-box${backgroundStyle ? " has-bg" : ""}"${backgroundStyle}`;
}

function kvkBoxHtml(kingdomId, key, names) {
  const label = expandKvkName(key.name, key.kvkNumber, names);
  const badge = key.isLatest ? '<span class="kvk-badge">Latest</span>' : "";
  const href = `dashboard.html?kd=${encodeURIComponent(kingdomId)}&kvk=${encodeURIComponent(key.kvkNumber)}`;
  return `
    <a ${selectionCardAttrs(key.name, names)} href="${href}">
      <div class="kvk-title">${escapeHtml(label)} ${badge}</div>
      <div class="kvk-stats">
        ${statHtml("Kill Points", key.kp)}
        ${statHtml("T4 Kills", key.t4)}
        ${statHtml("T5 Kills", key.t5)}
        ${statHtml("Deads", key.deads)}
        ${hasKvkAcclaim(key.kvkNumber) ? statHtml("Acclaim", key.acclaim) : ""}
      </div>
    </a>`;
}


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

export {};
