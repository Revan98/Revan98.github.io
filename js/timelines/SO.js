export default {
  "standard": {
    "code": "SO",
    "scenario": "Siege of Orléans",
    "variant": "standard",
    "version": 1,
    "fort": "Making Camp (20 Forts)",
    "flags": true,
    "flagStartHours": 576,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Alliance Stadium","hours":24,"after":"fort"},
      {"name":"Ancient Ruins (1st)","hours":60,"after":"fort","series":0,"occurrence":0},
      {"name":"Pass 4 (Z5)","hours":180,"after":"fort"},
      {"name":"Altar of Darkness (1st)","hours":324,"after":"fort","series":1,"occurrence":0},
      {"name":"2nd Auxiliary Slot","hours":336,"after":"fort"},
      {"name":"Pass 5 (Z6)","hours":444,"after":"fort"},
      {"name":"3rd Auxiliary Slot","hours":576,"after":"fort"},
      {"name":"Pass 6 (KL)","hours":684,"after":"flags"},
      {"name":"Pass 7","hours":804,"after":"flags"},
      {"name":"Ziggurat Capture","hours":900,"after":"flags"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":29,"everyHours":40,"first":2},
      {"name":"Altar of Darkness","count":11,"everyHours":86,"first":4}
    ],
    "extraFlagOffset": true
  }
};
