/** Default arrival airport per concert city. Users can change it. */
export const cityAirports: Record<string, string> = {
  橫濱: "HND",
  東京: "NRT",
  京都: "KIX",
  大阪: "KIX",
  磐城: "NRT",
  仙台: "SDJ",
  新潟: "KIJ",
  名古屋: "NGO",
  首爾: "ICN",
  全州: "ICN",
};

export const commonAirports: [string, [code: string, name: string][]][] = [
  ["台灣", [["TPE", "桃園"], ["TSA", "松山"], ["KHH", "高雄"], ["RMQ", "台中"]]],
  [
    "日本",
    [
      ["HND", "東京羽田"],
      ["NRT", "東京成田"],
      ["KIX", "大阪關西"],
      ["NGO", "名古屋"],
      ["FUK", "福岡"],
      ["CTS", "札幌"],
      ["OKA", "沖繩"],
      ["SDJ", "仙台"],
    ],
  ],
  ["韓國", [["ICN", "首爾仁川"], ["GMP", "首爾金浦"], ["PUS", "釜山"], ["CJU", "濟州"]]],
];

/** Origins offered on the trip budget page. */
export const homeAirports: [string, string][] = [
  ["TPE", "桃園 TPE"],
  ["TSA", "松山 TSA"],
  ["KHH", "高雄 KHH"],
  ["RMQ", "台中 RMQ"],
];

export const ticketSources: { title: string; url: string; domain: string }[] = [
  { title: "eplus 日本演出", url: "https://eplus.jp/sf/live/j-pop", domain: "eplus.jp" },
  { title: "eplus 韓流演出", url: "https://eplus.jp/sf/live/k-pop-asian/kanagawa", domain: "eplus.jp" },
  { title: "Lawson 韓流演出", url: "https://l-tike.com/concert/hanryu/", domain: "l-tike.com" },
  { title: "YES24 韓國演出", url: "https://ticket.yes24.com/Pages/English/Perf/FnPerfList.aspx", domain: "ticket.yes24.com" },
];

export function kayakUrl(origin: string, destination: string, depart: string, back: string) {
  return `https://www.kayak.com/flights/${origin}-${destination}/${depart}/${back}?sort=price_a`;
}
