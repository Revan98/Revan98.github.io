export default {
  "standard": {
    "code": "AI",
    "scenario": "Alliance Invictus",
    "variant": "standard",
    "version": 1,
    "fort": "First Steps (20 Forts)",
    "flags": false,
    "flagStartHours": null,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Curio","hours":48,"after":"fort"},
      {"name":"Ancient Ruins (1st)","hours":108,"after":"fort","series":0,"occurrence":0},
      {"name":"Pass 4 (Z5)","hours":204,"after":"fort"},
      {"name":"Pass 5 (Free Z6)","hours":348,"after":"fort"},
      {"name":"Altar of Darkness (1st)","hours":492,"after":"fort","series":1,"occurrence":0},
      {"name":"Altar of Darkness (2nd)","hours":578,"after":"fort","series":1,"occurrence":1},
      {"name":"Pass 7 (Z7)","hours":660,"after":"fort"},
      {"name":"Curio Swap","hours":672,"after":"fort"},
      {"name":"Pass 8 (KL)","hours":732,"after":"fort"},
      {"name":"Ziggurat Capture","hours":804,"after":"fort"},
      {"name":"Pass 7 Unsealed","hours":876,"after":"fort"},
      {"name":"Pass 9","hours":900,"after":"fort"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":28,"everyHours":40,"first":2},
      {"name":"Altar of Darkness","count":9,"everyHours":86,"first":5}
    ]
  }
};
