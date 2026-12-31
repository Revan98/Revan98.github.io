export default {
  "standard": {
    "code": "KB",
    "scenario": "Keener Blades",
    "variant": "standard",
    "version": 1,
    "fort": "First Steps (20 Forts)",
    "flags": true,
    "flagStartHours": 576,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Pass 4 (Z5)","hours":204,"after":"fort"},
      {"name":"Fighting Ancient Ruins (1st)","hours":420,"after":"fort","series":0,"occurrence":0},
      {"name":"Pass 5 (Free Z6)","hours":444,"after":"fort"},
      {"name":"Altar of Darkness (1st)","hours":564,"after":"fort","series":1,"occurrence":0},
      {"name":"Pass 8 (Z7)","hours":636,"after":"flags"},
      {"name":"Pass 9 (Z8)","hours":780,"after":"flags"},
      {"name":"Pass 10 (KL)","hours":876,"after":"flags"},
      {"name":"Ziggurat Capture","hours":972,"after":"flags"},
      {"name":"Pass 9 Unsealed","hours":1020,"after":"flags"},
      {"name":"Pass 8 Unsealed","hours":1044,"after":"flags"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":20,"everyHours":40,"first":2},
      {"name":"Altar of Darkness","count":8,"everyHours":86,"first":4}
    ]
  },
  "chapter": {
    "code": "KB",
    "scenario": "Keener Blades",
    "variant": "chapter",
    "version": 1,
    "fort": "First Steps (20 Forts)",
    "flags": true,
    "flagStartHours": 576,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Pass 4","hours":204,"after":"fort"},
      {"name":"Pass 5","hours":372,"after":"fort"},
      {"name":"Ancient Ruins","hours":420,"after":"fort","series":0,"occurrence":0},
      {"name":"Pass 6","hours":444,"after":"fort"},
      {"name":"Pass 7","hours":516,"after":"fort"},
      {"name":"Dark Altar","hours":564,"after":"fort","series":1,"occurrence":0},
      {"name":"Pass 8","hours":636,"after":"flags"},
      {"name":"Pass 9","hours":780,"after":"flags"},
      {"name":"Pass 10","hours":876,"after":"flags"},
      {"name":"Great Ziggurat","hours":972,"after":"flags"},
      {"name":"Pass 9 Unsealed","hours":1020,"after":"flags"},
      {"name":"Pass 11","hours":1044,"after":"flags"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":21,"everyHours":40,"first":3},
      {"name":"Dark Altar","count":9,"everyHours":86,"first":6}
    ]
  }
};
