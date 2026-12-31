export default {
  "standard": {
    "code": "KoN",
    "scenario": "King of the Nile",
    "variant": "standard",
    "version": 1,
    "fort": "First Steps (20 Forts)",
    "flags": true,
    "flagStartHours": 600,
    "events": [
      {"name":"LK Opening","hours":0,"after":"opening"},
      {"name":"Pass 4 (Free Z5/Z6)","hours":96,"after":"fort"},
      {"name":"Intermediate Season Strategies","hours":132,"after":"fort"},
      {"name":"Spring of Ra (1st)","hours":180,"after":"fort","series":0,"occurrence":0},
      {"name":"Advanced Season Strategies","hours":192,"after":"fort"},
      {"name":"Pass 6 (Z7)","hours":240,"after":"fort"},
      {"name":"Pass 7 (Free Z8)","hours":348,"after":"fort"},
      {"name":"Ultimate Season Strategies","hours":384,"after":"fort"},
      {"name":"Pass 8 (Z9)","hours":540,"after":"fort"},
      {"name":"Font of Ra (1st)","hours":588,"after":"fort","series":1,"occurrence":0},
      {"name":"Pass 9 Clash","hours":672,"after":"flags"},
      {"name":"Pass 8 Unsealed","hours":708,"after":"flags"},
      {"name":"Pass 10 (KL)","hours":732,"after":"flags"},
      {"name":"Ziggurat Capture","hours":828,"after":"flags"},
      {"name":"Pass 7 Unsealed","hours":924,"after":"flags"}
    ],
    "series": [
      {"name":"Spring of Ra","count":26,"everyHours":40,"first":3},
      {"name":"Font of Ra","count":8,"everyHours":86,"first":9}
    ]
  }
};
