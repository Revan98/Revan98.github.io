export default {
  "standard": {
    "code": "SoS",
    "scenario": "Storm of Stratagems",
    "variant": "standard",
    "version": 1,
    "fort": "First Steps (20 Forts)",
    "flags": true,
    "flagStartHours": 504,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Ancient Ruins (1st)","hours":132,"after":"fort","series":0,"occurrence":0},
      {"name":"Strategist/Provisioner Folio","hours":192,"after":"fort"},
      {"name":"Pass 4 (Z5)","hours":204,"after":"fort"},
      {"name":"Pass 5 (Free Z6)","hours":300,"after":"fort"},
      {"name":"Altar of Darkness (1st)","hours":396,"after":"fort","series":1,"occurrence":0},
      {"name":"Altar of Darkness (2nd)","hours":482,"after":"fort","series":1,"occurrence":1},
      {"name":"Battlemaster/Guardian Folio","hours":504,"after":"flags"},
      {"name":"Pass 7 (Z7)","hours":516,"after":"flags"},
      {"name":"Pass 8 Clash","hours":780,"after":"flags"},
      {"name":"Pass 9 (KL)","hours":852,"after":"flags"},
      {"name":"Pass 7 Unsealed","hours":852,"after":"flags"},
      {"name":"Ziggurat Capture","hours":924,"after":"flags"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":27,"everyHours":40,"first":1},
      {"name":"Altar of Darkness","count":10,"everyHours":86,"first":5}
    ]
  }
};
