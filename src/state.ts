// 画面の状態と、どの画面でも使う小さな道具
import type { Filter, Language, LanguageData } from "./data";
import type { Atlas } from "./geo";
import type { Locale } from "./labels";
import type { LetterData } from "./letters";

export interface State {
  locale: Locale;
  data: LanguageData;
  byCode: Map<string, Language>;
  byCountry: Map<string, Language[]>;
  letters: LetterData | null;
  atlas: Atlas;
  detailAtlas: Atlas | null;
  filter: Filter;
}

export function areaColor(area: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--area-${area}`).trim() || "#888";
}

export function countryName(state: State, code: string): string | undefined {
  const place = state.atlas.countries.get(code);
  if (!place) return undefined;
  return state.locale === "ja" ? place.nameJa : place.nameEn;
}
