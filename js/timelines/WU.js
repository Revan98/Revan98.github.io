export default {
  "standard": {
    "code": "WU",
    "scenario": "Warriors Unbound",
    "variant": "standard",
    "version": 1,
    "fort": "First Steps (20 Forts)",
    "flags": true,
    "flagStartHours": 552,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Artifacts","hours":48,"after":"fort"},
      {"name":"Ancient Ruins (1st)","hours":108,"after":"fort","series":0,"occurrence":0},
      {"name":"Pass 4 (Z5)","hours":180,"after":"fort"},
      {"name":"Pass 5 (Z6)","hours":444,"after":"fort"},
      {"name":"Altar of Darkness (1st)","hours":540,"after":"fort","series":1,"occurrence":0},
      {"name":"Pass 7","hours":780,"after":"flags"},
      {"name":"Pass 8 (KL)","hours":852,"after":"flags"},
      {"name":"Ziggurat Capture","hours":996,"after":"flags"},
      {"name":"Pass 6 Unsealed","hours":1044,"after":"flags"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":28,"everyHours":40,"first":2},
      {"name":"Altar of Darkness","count":8,"everyHours":86,"first":5}
    ],
    "extraFlagOffset": true
  }
};
