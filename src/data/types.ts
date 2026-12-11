export type ArtistRegion = "KR" | "JP" | "MIX";
export type Country = "JP" | "KR" | "TW";
export type ArtistKind = "boy" | "girl" | "band" | "solo" | "actor" | "unknown";

export type ConcertEvent = {
  id: string;
  artist: string;
  /** Other spellings people search with, space separated. */
  aliases: string;
  date: string;
  /** Local start time, empty when not announced. */
  time: string;
  city: string;
  venue: string;
  category: ArtistRegion;
  country: Country;
  kind: ArtistKind;
  source: string;
  url: string;
  verified: string;
};

export const regionLabels: Record<ArtistRegion, string> = {
  KR: "韓國藝人",
  JP: "日本藝人",
  MIX: "聯合演出／分類待確認",
};

export const countryLabels: Record<Country, string> = { JP: "日本", KR: "韓國", TW: "台灣" };

export const kindLabels: Record<ArtistKind, string> = {
  boy: "男團",
  girl: "女團",
  band: "樂團",
  solo: "個人歌手",
  actor: "演員見面會",
  unknown: "待分類／聯合演出",
};
