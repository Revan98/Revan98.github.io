export default {
  "standard": {
    "code": "SoB",
    "scenario": "Strife of the Eight",
    "variant": "standard",
    "version": 1,
    "fort": "First Steps (20 Forts)",
    "flags": true,
    "flagStartHours": null,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Pass 4 (Z5)","hours":204,"after":"fort"},
      {"name":"Ancient Ruins (1st)","hours":252,"after":"fort","series":0,"occurrence":0},
      {"name":"Pass 5 (Z6)","hours":420,"after":"fort"},
      {"name":"Altar of Darkness (1st)","hours":516,"after":"flags","series":1,"occurrence":0},
      {"name":"Pass 6","hours":636,"after":"flags"},
      {"name":"Pass 7 (KL)","hours":804,"after":"flags"},
      {"name":"Ziggurat Capture","hours":924,"after":"flags"},
      {"name":"Pass 4 Unsealed","hours":996,"after":"flags"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":24,"everyHours":40,"first":2},
      {"name":"Altar of Darkness","count":8,"everyHours":86,"first":4}
    ]
  }
};
