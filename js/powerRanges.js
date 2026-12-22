// Percentages in the editor and database are in percent units (65 means 65%).
function createPowerRangeEditor(root) {
  const rows = root.querySelector(".power-range-rows");
  const addButton = root.querySelector(".power-range-add");
  const formatPower = (value) => value == null ? "" : value.toLocaleString("en-US");

  function readPower(input) {
    const text = input.value.trim();
    if (!text) return null;
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return NaN;
    return Number(text.replaceAll(",", ""));
  }

  function appendRange(range) {
    const row = document.createElement("div");
    row.className = "power-range-row";
    row.innerHTML = `
      <label><span>Min power</span><input class="file" inputmode="numeric" required></label>
      <label><span>Max power</span><input class="file" inputmode="numeric" placeholder="No limit"></label>
      <label><span>Min DKP %</span><input class="file" type="number" min="0" step="any" required></label>
      <button type="button" class="power-range-remove" aria-label="Remove range" title="Remove range">
        <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
      </button>`;
    const [min, max, percent] = row.querySelectorAll("input");
    min.value = formatPower(range.min_power);
    max.value = formatPower(range.max_power);
    percent.value = range.percent ?? "";
    for (const field of [min, max]) {
      field.addEventListener("focus", () => {
        const value = readPower(field);
        if (Number.isSafeInteger(value)) field.value = String(value);
      });
      field.addEventListener("blur", () => {
        const value = readPower(field);
        if (Number.isSafeInteger(value)) field.value = formatPower(value);
      });
    }
    row.querySelector("button").addEventListener("click", () => {
      row.remove();
      addButton.focus();
    });
    rows.append(row);
    return min;
  }

  addButton.addEventListener("click", () => {
    const previous = rows.lastElementChild?.querySelectorAll("input")[1];
    const max = previous ? readPower(previous) : -1;
    const next = Number.isSafeInteger(max) ? max + 1 : null;
    appendRange({ min_power: next }).focus();
  });

  function setRanges(ranges) {
    rows.replaceChildren();
    ranges.forEach(appendRange);
  }

  function readRanges() {
    function invalid(field, message) {
      field.focus();
      throw new Error(message);
    }
    if (!rows.children.length) invalid(addButton, "Add at least one power range.");
    const ranges = Array.from(rows.children, (row) => {
      const [min, max, rate] = row.querySelectorAll("input");
      const low = readPower(min);
      const high = readPower(max);
      if (!Number.isSafeInteger(low)) invalid(min, "Enter a whole number for minimum power.");
      if (high !== null && (!Number.isSafeInteger(high) || high < low)) {
        invalid(max, "Maximum power must be at least the minimum, or blank for no limit.");
      }
      if (!Number.isFinite(rate.valueAsNumber) || rate.valueAsNumber < 0) {
        invalid(rate, "Enter a nonnegative percentage.");
      }
      return { min_power: low, max_power: high, percent: rate.valueAsNumber, min };
    });
    ranges.sort((a, b) => a.min_power - b.min_power);
    for (let i = 1; i < ranges.length; i++) {
      const previous = ranges[i - 1];
      if (previous.max_power === null || ranges[i].min_power <= previous.max_power) {
        invalid(ranges[i].min, `Power ranges overlap at ${formatPower(ranges[i].min_power)}. Both limits are inclusive.`);
      }
    }
    return ranges.map(({ min_power, max_power, percent }) => ({ min_power, max_power, percent }));
  }

  return { setRanges, readRanges };
}
