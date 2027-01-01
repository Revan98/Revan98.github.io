export function hasKvkAcclaim(kvk) {
  const match = String(kvk ?? "").trim().match(/^(?:kvk\s*)?(\d+)\b/i);
  return Boolean(match && Number(match[1]) >= 6);
}
