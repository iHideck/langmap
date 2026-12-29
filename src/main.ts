import "./styles.css";
import type { FeatureCollection, Geometry } from "geojson";
import type { Topology } from "topojson-specification";
import { confusables, markClues, type Segment } from "./clues";
import { EMPTY_FILTER, countriesOf, indexByCountry, name, neighbors, otherName, type Language, type LanguageData } from "./data";
import { h } from "./dom";
import { countriesFromTopology, regionsFromGeoJson, type Atlas } from "./geo";
import { clearMinis, renderHome } from "./homePage";
import { AREAS, FAMILIES, LEVELS, SCRIPTS, label, t, type Locale } from "./labels";
import { parseLettersHash, type LetterData } from "./letters";
import { renderLetters } from "./lettersPage";
import { detailMap } from "./map";
import { areaColor, countryName, type State } from "./state";

const BASE = import.meta.env.BASE_URL;

// ---- 小さな道具 ----

function storage(key: string, value?: string): string | null {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch {
    // 保存できない環境（プライベートブラウズなど）では、覚えずに続ける
  }
  return null;
}

async function json<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json() as Promise<T>;
}

async function loadAtlas(resolution: "110m" | "50m", regions: FeatureCollection<Geometry, { code: string }>): Promise<Atlas> {
  const topology = await json<Topology>(`geojson/world/countries/${resolution}.topojson`);
  return { ...countriesFromTopology(topology), regions: regionsFromGeoJson(regions) };
}

// ---- 言語のページ ----

function linkChips(state: State, languages: Language[]): HTMLElement {
  return h(
    "div",
    { class: "chips" },
    ...languages.map((l) =>
      h("a", { class: "chip", href: `#/${l.code}`, style: `--hl: var(--area-${l.area})` }, name(l, state.locale)),
    ),
  );
}

function segmentNodes(segments: Segment[]): (HTMLElement | string)[] {
  return segments.map((s) => (s.hit ? h("mark", { class: "clue-mark" }, s.text) : s.text));
}

function similarCard(state: State, language: Language): HTMLElement {
  const { locale } = state;
  const tip = locale === "ja" ? language.tip : language.tipEn;
  const sample = language.examples?.[0];
  return h(
    "a",
    { class: "similar-card", href: `#/${language.code}`, style: `--hl: var(--area-${language.area})` },
    h("h3", {}, name(language, locale), h("span", { class: "other" }, otherName(language, locale))),
    tip ? h("p", { class: "similar-tip" }, tip) : null,
    sample
      ? h("p", { class: "similar-sample", lang: language.code, dir: "auto" }, ...segmentNodes(markClues(sample.text, language)))
      : null,
  );
}

function renderDetail(state: State, root: HTMLElement, language: Language) {
  const { locale } = state;
  const atlas = state.detailAtlas ?? state.atlas;
  const color = areaColor(language.area);
  const map = detailMap(atlas, state.atlas, language.regions, {
    label: t(locale, "mapLabel", { name: name(language, locale) }),
    color,
    countryName: (code) => countryName(state, code),
    zoomIn: t(locale, "zoomIn"),
    zoomOut: t(locale, "zoomOut"),
    zoomReset: t(locale, "zoomReset"),
  });

  const countries = countriesOf(language).map((code) => {
    const partial = !language.regions.includes(code);
    const text = `${countryName(state, code) ?? code}${partial ? (locale === "ja" ? `（${t(locale, "partOf")}）` : ` (${t(locale, "partOf")})`) : ""}`;
    const a = h("a", { class: "chip", href: "#/" }, text);
    a.addEventListener("click", () => {
      state.filter = { ...EMPTY_FILTER, country: code };
      homeScroll = 0;
    });
    return a;
  });

  const clues = [...(language.clues?.letters ?? []), ...(language.clues?.words ?? [])];
  const tip = locale === "ja" ? language.tip : language.tipEn;
  const order = state.data.languages;
  const index = order.indexOf(language);
  const prev = order[(index - 1 + order.length) % order.length];
  const next = order[(index + 1) % order.length];
  const family = order.filter((l) => l.family === language.family && l !== language);
  const near = neighbors(language, state.byCountry);
  const similar = confusables(language, state.data.languages);

  const facts = h(
    "dl",
    { class: "facts" },
    h("dt", {}, t(locale, "spokenIn")),
    h("dd", {}, locale === "ja" ? language.region : language.regionEn),
    h("dt", {}, t(locale, "countries")),
    h("dd", {}, h("div", { class: "chips" }, ...countries)),
    h("dt", {}, t(locale, "script")),
    h("dd", {}, `${label(SCRIPTS, language.script, locale)}（${language.script}）`),
    h("dt", {}, t(locale, "family")),
    h("dd", {}, label(FAMILIES, language.family, locale)),
    h("dt", {}, t(locale, "area")),
    h("dd", {}, label(AREAS, language.area, locale)),
    h("dt", {}, t(locale, "level")),
    h("dd", {}, label(LEVELS, language.level, locale)),
  );

  const examples = (language.examples ?? []).map((e) =>
    h(
      "figure",
      { class: "example", lang: language.code },
      h("blockquote", { dir: "auto" }, ...segmentNodes(markClues(e.text, language))),
      h("figcaption", { dir: "auto" }, h("a", { href: e.url, rel: "noopener", target: "_blank" }, e.title)),
    ),
  );

  root.replaceChildren(
    h(
      "article",
      { class: "detail", style: `--hl: ${color}` },
      h(
        "nav",
        { class: "detail-nav" },
        h("a", { href: "#/" }, t(locale, "back")),
        h(
          "span",
          {},
          h("a", { href: `#/${prev.code}`, "aria-label": name(prev, locale) }, `← ${name(prev, locale)}`),
          " ",
          h("a", { href: `#/${next.code}`, "aria-label": name(next, locale) }, `${name(next, locale)} →`),
        ),
      ),
      h(
        "header",
        { class: "detail-head" },
        h("p", { class: "eyebrow" }, label(AREAS, language.area, locale)),
        h("h1", {}, name(language, locale)),
        h("p", { class: "other" }, otherName(language, locale), h("span", { class: "code" }, language.code)),
      ),
      h(
        "div",
        { class: "detail-grid" },
        h("div", { class: "detail-map-wrap" }, map, h("p", { class: "zoom-hint" }, t(locale, "zoomHint"))),
        h(
          "div",
          { class: "detail-side" },
          facts,
          tip
            ? h(
                "section",
                { class: "tip" },
                h("h2", {}, t(locale, "tip")),
                h("p", {}, tip),
                clues.length
                  ? h("p", { class: "clues", lang: language.code }, ...clues.map((c) => h("span", { class: "clue", dir: "auto" }, c)))
                  : null,
                examples.some((e) => e.querySelector(".clue-mark"))
                  ? h("p", { class: "clues-note" }, t(locale, "cluesMarked"))
                  : null,
              )
            : null,
        ),
      ),
      examples.length
        ? h(
            "section",
            { class: "examples" },
            h("h2", {}, t(locale, "examples")),
            ...examples,
            h("p", { class: "notice" }, t(locale, "examplesNotice")),
          )
        : null,
      similar.length
        ? h(
            "section",
            { class: "related" },
            h("h2", {}, t(locale, "similar")),
            h("div", { class: "similar-grid" }, ...similar.map((l) => similarCard(state, l))),
          )
        : null,
      near.length ? h("section", { class: "related" }, h("h2", {}, t(locale, "neighbors")), linkChips(state, near)) : null,
      family.length ? h("section", { class: "related" }, h("h2", {}, t(locale, "sameFamily")), linkChips(state, family)) : null,
    ),
  );
  document.title = `${name(language, locale)} — langmap`;
}

// ---- 全体 ----

function renderChrome(state: State) {
  const { locale } = state;
  document.documentElement.lang = locale;
  const toggle = h("div", { class: "locale", role: "group" });
  for (const l of ["ja", "en"] as Locale[]) {
    const b = h("button", { type: "button", "aria-pressed": String(l === locale) }, l === "ja" ? "日本語" : "English");
    b.addEventListener("click", () => {
      state.locale = l;
      storage("langmap.locale", l);
      render(state);
    });
    toggle.append(b);
  }
  const dark = document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === "dark"
    : matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = h(
    "button",
    { type: "button", class: "theme", "aria-label": t(locale, "theme"), title: t(locale, "theme") },
    dark ? "☀" : "☾",
  );
  theme.addEventListener("click", () => {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    storage("langmap.theme", next);
    render(state);
  });
  document.querySelector("#top")!.replaceChildren(
    h("a", { class: "brand", href: "#/" }, h("span", { class: "logo", "aria-hidden": "true" }), "langmap"),
    h("div", { class: "top-actions" }, toggle, theme),
  );
  document.querySelector("#credit")!.replaceChildren(
    h("p", {}, t(locale, "credit")),
    h("p", {}, t(locale, "disclaimer")),
  );
}

function render(state: State) {
  clearMinis();
  renderChrome(state);
  const root = document.querySelector<HTMLElement>("#app")!;
  const letters = parseLettersHash(location.hash);
  const language = letters ? undefined : currentLanguage(state);
  if (letters) {
    document.title = `${t(state.locale, "lettersTitle")} — langmap`;
    if (state.letters) renderLetters(root, { locale: state.locale, languages: state.data.languages, letters: state.letters }, letters);
    else void loadLetters(state);
  } else if (language) {
    renderDetail(state, root, language);
    if (!state.detailAtlas) void loadDetail(state);
  } else {
    document.title = "langmap";
    renderHome(state, root, () => render(state));
  }
}

async function loadLetters(state: State) {
  document.querySelector("#app")!.replaceChildren(h("p", { class: "loading" }, "…"));
  try {
    state.letters = await json<LetterData>("data/letters.json");
    render(state);
  } catch (error) {
    document.querySelector("#app")!.replaceChildren(h("p", { class: "empty" }, t(state.locale, "loadFailed")));
    console.error(error);
  }
}

let detailLoading: Promise<void> | null = null;
/** 一覧のスクロールの位置。言語のページから戻ったときに使う */
let homeScroll = 0;
let regionsCache: FeatureCollection<Geometry, { code: string }> | null = null;

function loadDetail(state: State): Promise<void> {
  detailLoading ??= loadAtlas("50m", regionsCache!).then((atlas) => {
    state.detailAtlas = atlas;
    if (!parseLettersHash(location.hash) && currentLanguage(state)) render(state);
  });
  return detailLoading;
}

function currentLanguage(state: State): Language | undefined {
  return state.byCode.get(decodeURIComponent(location.hash.replace(/^#\/?/, "")));
}

async function main() {
  const saved = storage("langmap.theme");
  if (saved === "light" || saved === "dark") document.documentElement.dataset.theme = saved;
  const savedLocale = storage("langmap.locale");
  const locale: Locale =
    savedLocale === "ja" || savedLocale === "en" ? savedLocale : navigator.language.startsWith("ja") ? "ja" : "en";

  const [data, regions] = await Promise.all([
    json<LanguageData>("data/languages.json"),
    json<FeatureCollection<Geometry, { code: string }>>("data/regions.geojson"),
  ]);
  regionsCache = regions;
  const atlas = await loadAtlas("110m", regions);
  const state: State = {
    locale,
    data,
    byCode: new Map(data.languages.map((l) => [l.code, l])),
    byCountry: indexByCountry(data.languages),
    letters: null,
    atlas,
    detailAtlas: null,
    filter: { ...EMPTY_FILTER },
  };
  // 一覧から言語のページへ行って戻ったときは、一覧のもとの位置に戻す
  const awayFromHome = () => Boolean(parseLettersHash(location.hash) ?? currentLanguage(state));
  let onDetail = awayFromHome();
  window.addEventListener("hashchange", () => {
    if (!onDetail) homeScroll = window.scrollY;
    render(state);
    const wasDetail = onDetail;
    onDetail = awayFromHome();
    if (onDetail) window.scrollTo(0, 0);
    else if (wasDetail) window.scrollTo(0, homeScroll);
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => render(state));
  render(state);
}

main().catch((error: unknown) => {
  document.querySelector("#app")!.textContent = String(error);
  console.error(error);
});
