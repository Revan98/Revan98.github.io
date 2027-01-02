export async function readDkpScan(file, XLSX) {
  if (!file) throw new Error("No file provided");
  const arrBuf = await file.arrayBuffer();
  const workbook = XLSX.read(arrBuf, { type: "array" });
  // Deep scans put the kingdom summary before the individual governors.
  const idHeaders = ["governor id", "character id", "id"];
  const normalizeHeader = (key) => key.trim().toLowerCase().replace(/\s+/g, " ");
  const sheet = workbook.Sheets.Governors;
  if (!sheet) throw new Error(`${file.name} must contain a worksheet named exactly "Governors".`);
  const json = XLSX.utils.sheet_to_json(sheet, { defval: null });
  if (!json.length || !Object.keys(json[0]).some((key) => idHeaders.includes(normalizeHeader(key)))) {
    throw new Error(`The Governors sheet in ${file.name} needs data and a Governor ID, Character ID or ID column.`);
  }

  return json.map((row) => {
    const normalized = {};
    Object.keys(row).forEach((columnKey) => {
      const key = normalizeHeader(columnKey);
      const value = row[columnKey];
      if (idHeaders.includes(key)) normalized.ID = value;
      else if (["username", "name"].includes(key)) normalized.Name = value;
      else if (["current power", "power"].includes(key))
        normalized.Power = value;
      else if (["total kill points", "kill points", "killpoints", "kills"].includes(key))
        normalized.Killpoints = value;
      else if (["deaths", "deads"].includes(key)) normalized.Deads = value;
      else if (["t4", "t4 kills", "tier 4 kills"].includes(key))
        normalized["T4 Kills"] = value;
      else if (["t5", "t5 kills", "tier 5 kills"].includes(key))
        normalized["T5 Kills"] = value;
      else if (
        ["ch", "city hall", "cityhall", "city hall level"].includes(key)
      )
        normalized.CH = value;
      else if (key === "acclaim") normalized.Acclaim = value;
      else if (key === "healed troops") normalized.healedTroops = value;
      else normalized[columnKey] = value;
    });
    return normalized;
  });
}

