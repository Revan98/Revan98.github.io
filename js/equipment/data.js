// equipData
import { supabaseRpc, supabaseSelectAll } from "../data/client.js";

function loadEditorInitialData() {
  return supabaseRpc("editor_init");
}

function addEditorSlot(kind) {
  return supabaseRpc("editor_add_slot", { p_kind: kind }, { auth: true });
}

function loadEditorGovernor(governorId) {
  return supabaseRpc("editor_load", { p_gov: Number(governorId) });
}

function saveEditorGovernor({ govId: governorId, name, equipment, armaments, skins, vip: vipLevel }) {
  return supabaseRpc("editor_save_governor", {
    p_gov: Number(governorId),
    p_name: name,
    p_equipment: equipment,
    p_armaments: armaments,
    p_skins: skins,
    p_vip: vipLevel,
  }, { auth: true });
}

function listEditorFarms() {
  return supabaseSelectAll(
    "farm_link_periods",
    "select=id,name,player_id,power,killpoints,deads,ch,acc_type,main_id,inferred&order=name.asc,id.asc&kvk_id=eq." + editorSeason(),
  );
}

function saveEditorFarm({ id = null, name, player, power, killpoints, deads, ch: cityHallLevel, accType: accountType, main }) {
  return supabaseRpc("editor_farm_save", {
    p_kvk_id: editorSeason(),
    p_id: id,
    p_name: name,
    p_player: player,
    p_power: power,
    p_kp: killpoints,
    p_deads: deads,
    p_ch: cityHallLevel,
    p_acc_type: accountType,
    p_main: main,
  }, { auth: true });
}

function deleteEditorFarm(id) {
  return supabaseRpc("editor_farm_delete", { p_id: id, p_kvk_id: editorSeason() }, { auth: true });
}

function editorSeason() {
  const id = Number(document.getElementById("farmSeason").value);
  if (!id) throw new Error("Select a KvK first.");
  return id;
}

async function loadAllEquipmentRows() {
  const [items, pairs] = await Promise.all([
    supabaseSelectAll("governor_equipment", "select=item&order=governor_id,march,slot"),
    supabaseSelectAll("commander_pairs", "select=commander1,commander2&order=governor_id,pair_no"),
  ]);
  return Array.from({ length: Math.max(items.length, pairs.length) }, (_, index) => ({
    item: items[index]?.item, pair1_comm1: pairs[index]?.commander1, pair1_comm2: pairs[index]?.commander2,
  }));
}

export { loadEditorInitialData, addEditorSlot, loadEditorGovernor, saveEditorGovernor, listEditorFarms, saveEditorFarm, deleteEditorFarm, editorSeason, loadAllEquipmentRows };
