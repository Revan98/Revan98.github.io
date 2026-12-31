export default {
  "standard": {
    "code": "ToW",
    "scenario": "Tides of War",
    "variant": "standard",
    "version": 1,
    "fort": "First Steps (20 Forts)",
    "flags": false,
    "flagStartHours": null,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Ancient Ruins (1st)","hours":84,"after":"fort","series":0,"occurrence":0},
      {"name":"Pass 4 (Z5)","hours":180,"after":"fort"},
      {"name":"Pass 5 (Free Z6)","hours":372,"after":"fort"},
      {"name":"Altar of Darkness (1st)","hours":444,"after":"fort","series":1,"occurrence":0},
      {"name":"Altar of Darkness (2nd)","hours":530,"after":"fort","series":1,"occurrence":1},
      {"name":"Altar of Darkness (3rd)","hours":616,"after":"fort","series":1,"occurrence":2},
      {"name":"Pass 7 Clash","hours":636,"after":"fort"},
      {"name":"Pass 8 (KL)","hours":684,"after":"fort"},
      {"name":"Ziggurat Capture","hours":732,"after":"fort"},
      {"name":"Pass 9","hours":804,"after":"fort"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":28,"everyHours":40,"first":1},
      {"name":"Altar of Darkness","count":9,"everyHours":86,"first":4}
    ]
  },
  "fixed": {
    "code": "ToW",
    "scenario": "Tides of War",
    "variant": "fixed",
    "version": 1,
    "fort": null,
    "flags": false,
    "flagStartHours": null,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Ancient Ruins (1st)","hours":108,"after":"opening","series":0,"occurrence":0},
      {"name":"Pass 4 (Z5)","hours":205,"after":"opening"},
      {"name":"Pass 5 (Free Z6)","hours":397,"after":"opening"},
      {"name":"Altar of Darkness (1st)","hours":468,"after":"opening","series":1,"occurrence":0},
      {"name":"Altar of Darkness (2nd)","hours":554,"after":"opening","series":1,"occurrence":1},
      {"name":"Altar of Darkness (3rd)","hours":640,"after":"opening","series":1,"occurrence":2},
      {"name":"Pass 7 Clash","hours":661,"after":"opening"},
      {"name":"Pass 8 (KL)","hours":709,"after":"opening"},
      {"name":"Ziggurat Capture","hours":756,"after":"opening"},
      {"name":"Pass 9","hours":829,"after":"opening"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":28,"everyHours":40,"first":1},
      {"name":"Altar of Darkness","count":9,"everyHours":86,"first":4}
    ]
  }
};
