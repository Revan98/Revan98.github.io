export default {
  "standard": {
    "code": "MA",
    "scenario": "Mighty Assembly",
    "variant": "standard",
    "version": 1,
    "fort": "First Steps (20 Forts)",
    "flags": false,
    "flagStartHours": null,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Ancient Ruins (1st)","hours":108,"after":"fort","series":0,"occurrence":0},
      {"name":"Pass 4 (Z5)","hours":204,"after":"fort"},
      {"name":"Pass 5 (Free Z6)","hours":372,"after":"fort"},
      {"name":"Altar of Darkness/Ashes (1st)","hours":468,"after":"fort","series":1,"occurrence":0},
      {"name":"Altar of Darkness/Ashes (2nd)","hours":554,"after":"fort","series":1,"occurrence":1},
      {"name":"Pass 7 Clash","hours":636,"after":"fort"},
      {"name":"Pass 8 (KL)","hours":708,"after":"fort"},
      {"name":"Ziggurat Capture","hours":780,"after":"fort"},
      {"name":"Pass 9","hours":852,"after":"fort"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":28,"everyHours":40,"first":1},
      {"name":"Altar of Darkness","count":9,"everyHours":86,"first":4}
    ]
  }
};
