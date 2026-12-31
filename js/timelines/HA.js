export default {
  "standard": {
    "code": "HA",
    "scenario": "Heroic Anthem",
    "variant": "standard",
    "version": 1,
    "fort": "First Steps (20 Forts)",
    "flags": true,
    "flagStartHours": 384,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Alliance Stadium","hours":48,"after":"fort"},
      {"name":"Ancient Ruins (1st)","hours":108,"after":"fort","series":0,"occurrence":0},
      {"name":"Pass 4 (Z5)","hours":180,"after":"fort"},
      {"name":"Pass 5 (Free Z6)","hours":372,"after":"fort"},
      {"name":"Altar of Darkness (1st)","hours":420,"after":"flags","series":1,"occurrence":0},
      {"name":"Altar of Darkness (2nd)","hours":506,"after":"flags","series":1,"occurrence":1},
      {"name":"Altar of Darkness (3rd)","hours":592,"after":"flags","series":1,"occurrence":2},
      {"name":"Pass 7 Clash","hours":660,"after":"flags"},
      {"name":"Pass 8 (KL)","hours":732,"after":"flags"},
      {"name":"Ziggurat Capture","hours":876,"after":"flags"},
      {"name":"Pass 5 Unsealed","hours":948,"after":"flags"},
      {"name":"Pass 4 Unsealed","hours":1044,"after":"flags"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":28,"everyHours":40,"first":2},
      {"name":"Altar of Darkness","count":10,"everyHours":86,"first":5}
    ]
  },
  "fixed": {
    "code": "HA",
    "scenario": "Heroic Anthem",
    "variant": "fixed",
    "version": 1,
    "fort": null,
    "flags": false,
    "flagStartHours": null,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Ancient Ruins (1st)","hours":132,"after":"opening","series":0,"occurrence":0},
      {"name":"Pass 4 (Z5)","hours":205,"after":"opening"},
      {"name":"Pass 5 (Free Z6)","hours":397,"after":"opening"},
      {"name":"Altar of Darkness (1st)","hours":492,"after":"opening","series":1,"occurrence":0},
      {"name":"Altar of Darkness (2nd)","hours":578,"after":"opening","series":1,"occurrence":1},
      {"name":"Altar of Darkness (3rd)","hours":664,"after":"opening","series":1,"occurrence":2},
      {"name":"Pass 7 Clash","hours":733,"after":"opening"},
      {"name":"Pass 8 (KL)","hours":805,"after":"opening"},
      {"name":"Ziggurat Capture","hours":948,"after":"opening"},
      {"name":"Pass 5 Unsealed","hours":1021,"after":"opening"},
      {"name":"Pass 4 Unsealed","hours":1117,"after":"opening"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":27,"everyHours":40,"first":1},
      {"name":"Altar of Darkness","count":9,"everyHours":86,"first":4}
    ]
  },
  "rest": {
    "code": "HA",
    "scenario": "Heroic Anthem",
    "variant": "rest",
    "version": 1,
    "fort": "First Steps (20 Forts)",
    "flags": true,
    "flagStartHours": 384,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Ancient Ruins (1st)","hours":108,"after":"fort","series":0,"occurrence":0},
      {"name":"Pass 4 (Z5)","hours":180,"after":"fort"},
      {"name":"Pass 5 (Free Z6)","hours":372,"after":"fort"},
      {"name":"Altar of Darkness (1st)","hours":420,"after":"flags","series":1,"occurrence":0},
      {"name":"Altar of Darkness (2nd)","hours":506,"after":"flags","series":1,"occurrence":1},
      {"name":"Altar of Darkness (3rd)","hours":592,"after":"flags","series":1,"occurrence":2},
      {"name":"Pass 7 Clash","hours":660,"after":"flags"},
      {"name":"Pass 8 (KL)","hours":732,"after":"flags"},
      {"name":"Ziggurat Capture","hours":876,"after":"flags"},
      {"name":"Pass 5 Unsealed","hours":948,"after":"flags"},
      {"name":"Pass 4 Unsealed","hours":1044,"after":"flags"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":28,"everyHours":40,"first":1},
      {"name":"Altar of Darkness","count":10,"everyHours":86,"first":4}
    ]
  }
};
