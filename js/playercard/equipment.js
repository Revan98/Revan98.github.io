import { isEmptyValue } from "../game/reference.js";

const EQUIPMENT_SLOTS = [
  { key: "helm", label: "Helm", id: "helmet" },
  { key: "chest", label: "Chest", id: "chest" },
  { key: "weapon", label: "Weapon", id: "weapon" },
  { key: "gloves", label: "Gloves", id: "gloves" },
  { key: "legs", label: "Legs", id: "legs" },
  { key: "boots", label: "Boots", id: "boots" },
  { key: "accessory", label: "Acc.", id: "accessory" },
  { key: "accessory_sec", label: "Acc.2", id: "accessory_sec" },
];

function isMarchEmpty(row, suffix) {
  return EQUIPMENT_SLOTS.every((slot) => {
    const slotColumnKey = suffix ? `${slot.key}_${suffix}` : slot.key;
    return isEmptyValue(row[slotColumnKey]);
  });
}
function getEquipmentRarityByName(name) {
  if (isEmptyValue(name)) return "empty";
  const normalizedName = String(name).trim().toLowerCase();
  if (normalizedName.endsWith("gray")) return "gray";
  if (normalizedName.endsWith("gr")) return "green";
  if (normalizedName.endsWith("g")) return "gold";
  if (normalizedName.endsWith("p")) return "purple";
  if (normalizedName.endsWith("b")) return "blue";
  return "unknown";
}

export { EQUIPMENT_SLOTS, isMarchEmpty, getEquipmentRarityByName };
