export default {
  "standard": {
    "code": "SoT",
    "scenario": "Song of Troy",
    "variant": "standard",
    "version": 1,
    "fort": "Journey to Troy (20 Forts)",
    "flags": false,
    "flagStartHours": null,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Trojan Horse","hours":48,"after":"fort"},
      {"name":"Ancient Ruins (1st)","hours":108,"after":"fort","series":0,"occurrence":0},
      {"name":"Olympian Arena (1st)","hours":108,"after":"fort"},
      {"name":"Emblem of Nike (Artifact)","hours":120,"after":"fort"},
      {"name":"Pass 4 (Z5)","hours":180,"after":"fort"},
      {"name":"Patron Adjustment (1st)","hours":216,"after":"fort"},
      {"name":"Pass 5 (Free Z6)","hours":348,"after":"fort"},
      {"name":"Olympian Arena (2nd)","hours":348,"after":"fort"},
      {"name":"Altar of Darkness (1st)","hours":420,"after":"fort","series":1,"occurrence":0},
      {"name":"Altar of Darkness (2nd)","hours":506,"after":"fort","series":1,"occurrence":1},
      {"name":"Altar of Darkness (3rd)","hours":592,"after":"fort","series":1,"occurrence":2},
      {"name":"Patron Adjustment (2nd)","hours":600,"after":"fort"},
      {"name":"Altar of Darkness (4th)","hours":678,"after":"fort","series":1,"occurrence":3},
      {"name":"Olympian Arena (3rd)","hours":684,"after":"fort"},
      {"name":"Pass 7 Clash","hours":756,"after":"fort"},
      {"name":"Pass 8 (KL)","hours":852,"after":"fort"},
      {"name":"Ziggurat Capture","hours":900,"after":"fort"},
      {"name":"Pass 9","hours":1020,"after":"fort"},
      {"name":"Olympian Arena (4th)","hours":1068,"after":"fort"}
    ],
    "series": [
      {"name":"Ancient Ruins","count":28,"everyHours":40,"first":2},
      {"name":"Altar of Darkness","count":10,"everyHours":86,"first":9}
    ]
  }
};
