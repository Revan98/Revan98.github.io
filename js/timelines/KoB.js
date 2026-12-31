export default {
  "standard": {
    "code": "KoB",
    "scenario": "King of All Britain",
    "variant": "standard",
    "version": 1,
    "fort": "Four Kings Enter... (20 Forts)",
    "flags": false,
    "flagStartHours": null,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Megingjörð (Artifact)","hours":48,"after":"fort"},
      {"name":"Ancient Ruins (1st)","hours":108,"after":"fort","series":0,"occurrence":0},
      {"name":"Pass 4 (Z5) + Burhs","hours":204,"after":"fort"},
      {"name":"Pass 5 (Free Z6)","hours":348,"after":"fort"},
      {"name":"Stratagems - Batch 2","hours":384,"after":"fort"},
      {"name":"Altar of Darkness (1st)","hours":444,"after":"fort","series":1,"occurrence":0},
      {"name":"Altar of Darkness (2nd)","hours":530,"after":"fort","series":1,"occurrence":1},
      {"name":"Altar of Darkness (3rd)","hours":616,"after":"fort","series":1,"occurrence":2},
      {"name":"Stratagems - Batch 3","hours":624,"after":"fort"},
      {"name":"Pass 7 Clash","hours":684,"after":"fort"},
      {"name":"Pass 8 (KL)","hours":756,"after":"fort"},
      {"name":"Ziggurat Capture","hours":828,"after":"fort"},
      {"name":"Pass 9","hours":948,"after":"fort"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":28,"everyHours":40,"first":2},
      {"name":"Altar of Darkness","count":9,"everyHours":86,"first":6}
    ]
  }
};
