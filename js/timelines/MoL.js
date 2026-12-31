export default {
  "standard": {
    "code": "MoL",
    "scenario": "March of the Legions",
    "variant": "standard",
    "version": 1,
    "fort": "First Steps (25 Forts)",
    "flags": false,
    "flagStartHours": null,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Knot of Serpentine Fate (Artifact)","hours":48,"after":"fort"},
      {"name":"Intermediate Season Strategies","hours":96,"after":"fort"},
      {"name":"Lvl 1 Small Civitates","hours":108,"after":"fort"},
      {"name":"Ancient Ruins (1st)","hours":156,"after":"fort","series":0,"occurrence":0},
      {"name":"Pass 4 (Z5)","hours":180,"after":"fort"},
      {"name":"Lvl 2 Small Civitates","hours":180,"after":"fort"},
      {"name":"Pass 5 (Z6) Unsealed","hours":183,"after":"fort"},
      {"name":"Advanced Season Strategies","hours":288,"after":"fort"},
      {"name":"Pass 6 (Free Z7)","hours":348,"after":"fort"},
      {"name":"Ultimate Season Strategies","hours":456,"after":"fort"},
      {"name":"Altar of Darkness (1st)","hours":468,"after":"fort","series":1,"occurrence":0},
      {"name":"Altar of Darkness (2nd)","hours":554,"after":"fort","series":1,"occurrence":1},
      {"name":"Altar of Darkness (3rd)","hours":640,"after":"fort","series":1,"occurrence":2},
      {"name":"Lvl 3 Large Civitates","hours":516,"after":"fort"},
      {"name":"Lvl 4 Large Civitates","hours":612,"after":"fort"},
      {"name":"Pass 8 (KL)","hours":660,"after":"fort"},
      {"name":"Ziggurat Capture","hours":732,"after":"fort"},
      {"name":"Pass 8 Unsealed","hours":828,"after":"fort"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":27,"everyHours":40,"first":4},
      {"name":"Altar of Darkness","count":9,"everyHours":86,"first":11}
    ]
  }
};
