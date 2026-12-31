// Local test data only. Kingdom 2247, KvK 9. Heroic Anthem, November 2026.
// Chapter Timeline B7:G33. Durations are minutes. Unlock offsets are hours after the chapter ends.
function localKvk9Schedule() {
  const opening = Date.parse("2026-11-20T00:00:00Z");
  const rows = [
    ["First Steps",213,"A total of 20 alliance fortresses were built between all alliances in the Lost Kingdom.",[["Karuak · Easy",0],["Crusader Camp",12]]],
    ["Eye for an Eye",2880,"Your coalition controlled 1 crusader camp at the end of the chapter.",[["RCF · Coalition 4+1",12]]],
    ["Turf Wars",2880,"Your camp controlled its own crusader fortress at the end of the chapter.",[["Ancient Ruins (1st)",12]]],
    ["Retribution",1440,"Your troops defeated 3 ruins stalkers.",[]],
    ["Revenge",2880,"Your coalition destroyed 100 lvl 11+ barbarian forts.",[["Mountain Warfare · 1st",0],["Pass 4 (Z5)",12]]],
    ["Storm Clouds",2880,"Your coalition controlled 1 lvl 4 pass at the end of the chapter.",[["Sanctuary Capture",12]]],
    ["Pilgrimage",2880,"Your coalition controlled 1 sanctuary at the end of the chapter.",[["Karuak · Normal",0],["Level 12 forts",0]]],
    ["Strife and Conflict",2880,"Your coalition destroyed 100 lvl 12+ barbarian forts.",[]],
    ["Hand in Hand",2880,"Complete at least 10 quests assigned by epic commanders.",[["Mountain Warfare · 2nd",0],["Pass 5 (Free Z6)",12],["Alliance Stadium",12]]],
    ["Pushing Forward",1440,"Your coalition controlled 1 lvl 5 pass at the end of the chapter.",[]],
    ["Siege the Land",30,"A total of 200 crusader flags were built between all coalitions in the Lost Kingdom.",[["Mountain Warfare · 3rd",0],["Pass 6 (Altars)",12]]],
    ["Access Granted",1440,"Your coalition controlled 1 lvl 6 pass at the end of the chapter.",[["Altar of Darkness (1st)",12]]],
    ["Sacrificial Offering",1440,"Your troops defeated 3 dark stalkers.",[["Level 13 forts",0]]],
    ["Drums of War",2880,"Your coalition destroyed 100 lvl 13+ barbarian forts.",[]],
    ["Hall of Unity",2880,"Complete at least 10 quests assigned by legendary commanders.",[["Circle Capture",12]]],
    ["Indomitable Contender",2880,"Your coalition controlled 1 circle at the end of the chapter.",[["Level 14 forts",0]]],
    ["Play it Safe",1440,"Defeat 100 lvl 41+ barbarian troops.",[]],
    ["Brink of Annihilation",2880,"Your coalition destroyed 100 lvl 14+ barbarian forts.",[["Mountain Warfare · 4th",0],["Pass 7 Clash",12]]],
    ["Arrows Nocked",1440,"Your coalition controlled 1 lvl 7 pass at the end of the chapter.",[]],
    ["Wolves and Lambs",2880,"Your troops killed or severely wounded 1,000,000 units of other camps.",[["Karuak · Hard",0],["Mountain Warfare · 5th",0],["Pass 8 (KL)",12]]],
    ["Siege",2880,"Your coalition controlled 1 lvl 8 pass at the end of the chapter.",[]],
    ["Stormy Seas",2880,"Your troops killed or severely wounded 2,000,000 units of other camps.",[["Level 15 forts",0]]],
    ["Unending Victory",2880,"Your coalition destroyed 100 lvl 15+ barbarian forts.",[["Karuak · Nightmare",0],["Battle of the Peaks",0],["Ziggurat Capture",12]]],
    ["Holy Site Heroes",4320,"Your coalition controlled the Great Ziggurat at the end of the chapter.",[["Pass 5 Unsealed",12]]],
    ["Holy Site Melee",2880,"Your camp controlled 3 other camps' crusader camps at the end of the chapter.",[]],
    ["Total Aggression",2880,"Your camp controlled 1 other camp's crusader fortress at the end of the chapter.",[["Pass 4 Unsealed",12]]],
    ["Ruler's Glory",4320,"Your coalition controlled 3 sanctuaries at the end of the chapter.",[]],
  ];
  const iso = ms => new Date(ms).toISOString();
  let cursor = opening;
  const items = rows.map(([title, minutes, objective, unlocks]) => {
    const start = cursor;
    cursor += minutes * 60000;
    const unlocked = unlocks.map(([name, delay]) => ({
      name, at:iso(cursor + delay * 3600000), chapter:title
    }));
    // Two countdowns have a separate opening time in the chapter examples.
    const countdown = title === "Revenge" ? {target:"Pass 4", action:"Semi-protected"} :
      title === "Unending Victory" ? {target:"The Great Ziggurat", action:"Open for contention"} : null;
    return {name:title, at:iso(start), until:iso(cursor), objective, unlocks:unlocked, countdown,
      affectsPasses:title === "First Steps" || title === "Siege the Land"};
  });
  const tracks = [{name:"Lost Kingdom", items}];
  const unlocks = items.flatMap(item => item.unlocks);
  function repeat(name, everyHours, count) {
    const first = unlocks.find(e => e.name === name + " (1st)").at;
    const times = Array.from({length:count}, (_,i) => iso(Date.parse(first) + i * everyHours * 3600000));
    return {name, first, everyHours, count, times};
  }
  const ruins = repeat("Ancient Ruins",40,28);
  const altars = repeat("Altar of Darkness",86,10);
  return {title:"Heroic Anthem KvK", tracks, events:[], series:[ruins,altars]};
}
