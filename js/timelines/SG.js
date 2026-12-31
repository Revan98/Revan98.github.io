export default {
  "standard": {
    "code": "SG",
    "scenario": "Shifting Gears",
    "variant": "standard",
    "version": 1,
    "fort": "First Steps (20 Forts)",
    "flags": false,
    "flagStartHours": null,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Artillery Troops","hours":0,"after":"fort"},
      {"name":"Ancient Ruins (1st)","hours":108,"after":"fort","series":0,"occurrence":0},
      {"name":"Skirmisher Troops","hours":120,"after":"fort"},
      {"name":"Pass 4 (Z5)","hours":204,"after":"fort"},
      {"name":"Pass 5 (Free Z6)","hours":396,"after":"fort"},
      {"name":"Altar of Darkness (1st)","hours":492,"after":"fort","series":1,"occurrence":0},
      {"name":"Altar of Darkness (2nd)","hours":578,"after":"fort","series":1,"occurrence":1},
      {"name":"Altar of Darkness (3rd)","hours":664,"after":"fort","series":1,"occurrence":2},
      {"name":"Pass 7 Clash","hours":708,"after":"fort"},
      {"name":"Pass 8 (KL)","hours":780,"after":"fort"},
      {"name":"Ziggurat Capture","hours":828,"after":"fort"},
      {"name":"Pass 9","hours":900,"after":"fort"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":28,"everyHours":40,"first":2},
      {"name":"Altar of Darkness","count":9,"everyHours":86,"first":6}
    ]
  }
};
