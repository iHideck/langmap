// 一覧のページ。世界地図・文字の見本帳・絞り込み・言語のカード
import { dominantArea, indexByCountry, matches, name, otherName, type Filter, type Language } from "./data";
import { h } from "./dom";
import { AREAS, AREA_ORDER, FAMILIES, SCRIPTS, SCRIPT_GLYPHS, label, t } from "./labels";
import { drawMini, palette, worldMap } from "./map";
import { areaColor, countryName, type State } from "./state";

// ---- 一覧の小さな地図は、見えたときに描く ----

const minis = new Map<HTMLCanvasElement, { codes: string[]; area: string }>();
let miniObserver: IntersectionObserver | null = null;

function observeMini(state: State, canvas: HTMLCanvasElement, language: Language) {
  minis.set(canvas, { codes: language.regions, area: language.area });
  miniObserver ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const target = entry.target as HTMLCanvasElement;
        const info = minis.get(target);
        miniObserver?.unobserve(target);
        if (info) drawMini(target, state.atlas, info.codes, palette(areaColor(info.area)));
      }
    },
    { rootMargin: "300px" },
  );
  miniObserver.observe(canvas);
}

/** 一覧のカードを捨てる前に、小さな地図の見張りをやめる */
export function clearMinis() {
  minis.clear();
  miniObserver?.disconnect();
}

// ---- 一覧 ----

function card(state: State, language: Language): HTMLElement {
  const { locale } = state;
  const canvas = h("canvas", { class: "mini", "aria-hidden": "true" });
  observeMini(state, canvas, language);
  const specimen = language.examples?.[0];
  const a = h(
    "a",
    { class: "card", href: `#/${language.code}`, style: `--hl: var(--area-${language.area})` },
    canvas,
    h(
      "div",
      { class: "card-body" },
      // 本文は長いので、リンクの名前に入れない
      specimen && h("p", { class: "specimen", lang: language.code, dir: "auto", "aria-hidden": "true" }, specimen.text),
      h("div", { class: "card-head" }, h("h3", {}, name(language, locale)), h("span", { class: "code" }, language.code)),
      h("p", { class: "other" }, otherName(language, locale)),
      h("p", { class: "region" }, locale === "ja" ? language.region : language.regionEn),
      h(
        "p",
        { class: "tags" },
        h("span", { class: "tag" }, label(SCRIPTS, language.script, locale)),
        h("span", { class: "tag" }, label(FAMILIES, language.family, locale)),
      ),
    ),
  );
  return a;
}

function chip(text: string, active: boolean, onClick: () => void, color?: string, key?: string): HTMLButtonElement {
  const b = h("button", { class: `chip${active ? " active" : ""}`, type: "button", "aria-pressed": String(active) }, text);
  if (key) b.dataset.key = key;
  if (color) b.style.setProperty("--hl", color);
  b.addEventListener("click", onClick);
  return b;
}

function select(options: [string, string][], value: string | null, allLabel: string, key: string, onChange: (v: string | null) => void) {
  const s = h("select", { "data-key": key });
  s.append(h("option", { value: "" }, allLabel));
  for (const [v, text] of options) {
    const o = h("option", { value: v }, text);
    if (v === value) o.selected = true;
    s.append(o);
  }
  s.addEventListener("change", () => onChange(s.value || null));
  return s;
}

/** 一覧のページを root に描く。rerender は、画面の全体を今の state で描き直す */
export function renderHome(state: State, root: HTMLElement, rerender: () => void) {
  const { locale, data } = state;
  const max = Math.max(...[...state.byCountry.values()].map((l) => l.length));

  // 検索の文字のほかで絞り込むと画面を作り直すので、data-key の付いた要素のフォーカスと、data-scroll の付いた列の横の位置を引き継ぐ
  const update = (patch: Partial<Filter>) => {
    state.filter = { ...state.filter, ...patch };
    const active = document.activeElement as HTMLElement | null;
    const key = active?.dataset.key;
    const caret = active instanceof HTMLInputElement ? active.selectionStart : null;
    const scrolls = [...document.querySelectorAll<HTMLElement>("[data-scroll]")].map((e) => [e.dataset.scroll, e.scrollLeft] as const);
    rerender();
    for (const [name, left] of scrolls) {
      const row = document.querySelector<HTMLElement>(`[data-scroll="${name}"]`);
      if (row) row.scrollLeft = left;
    }
    const next = key ? document.querySelector<HTMLElement>(`[data-key="${key}"]`) : null;
    next?.focus({ preventScroll: true });
    if (next instanceof HTMLInputElement && caret !== null) next.setSelectionRange(caret, caret);
  };

  // 絞り込んだ一覧が見えるところまで送る（スマートフォンでは地図や文字の見本帳の下に隠れるため）
  const revealList = () => {
    const status = document.querySelector(".status");
    if (status && status.getBoundingClientRect().top > window.innerHeight * 0.6) {
      status.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // 件数の行が、画面の上に付いた検索欄の下に隠れていたら、検索欄のすぐ下まで戻す。打つたびに動いて見えないよう、すぐに送る。
  // 狭い画面では検索欄が画面の上に付かず、送ると検索欄が画面の外に出るので、動かさない
  const revealUnderControls = () => {
    if (getComputedStyle(controls).position !== "sticky") return;
    const hidden = controls.getBoundingClientRect().bottom - status.getBoundingClientRect().top;
    if (hidden > 0) window.scrollBy({ top: -hidden, behavior: "instant" });
  };

  const families = [...new Set(data.languages.map((l) => l.family))]
    .map((f): [string, string] => [f, label(FAMILIES, f, locale)])
    .sort((a, b) => a[1].localeCompare(b[1], locale));
  const scripts = [...new Set(data.languages.map((l) => l.script))]
    .map((s): [string, string] => [s, label(SCRIPTS, s, locale)])
    .sort((a, b) => a[1].localeCompare(b[1], locale));

  // 検索の文字で変わる所。入れ物は残し、showResults が中身だけを差し替える
  const world = h("div", { class: "world" });
  const status = h("div", { class: "status" });
  const list = h("section", { class: "list" });

  const showResults = () => {
    clearMinis();
    const filtered = data.languages.filter((l) => matches(l, state.filter));

    // 世界地図
    const filtering = state.filter.area || state.filter.family || state.filter.script || state.filter.query;
    const shown = filtering ? indexByCountry(filtered) : state.byCountry;
    world.replaceChildren(
      worldMap(state.atlas, {
        label: t(locale, "worldLabel"),
        intensity: (code) => {
          const n = shown.get(code)?.length ?? 0;
          return n === 0 ? 0 : 0.25 + 0.75 * Math.sqrt(n / max);
        },
        color: (code) => `var(--area-${dominantArea(shown.get(code) ?? [], AREA_ORDER)})`,
        title: (code) => `${countryName(state, code) ?? code} — ${t(locale, "count", { n: shown.get(code)?.length ?? 0 })}`,
        countryName: (code) => countryName(state, code),
        selected: state.filter.country,
        onSelect: (code) => {
          update({ country: state.filter.country === code ? null : code });
          revealList();
        },
      }),
    );

    // 件数
    const surprise = h("button", { class: "surprise", type: "button", title: t(locale, "surpriseHint") }, t(locale, "surprise"));
    surprise.addEventListener("click", () => {
      location.hash = `#/${filtered[Math.floor(Math.random() * filtered.length)].code}`;
    });
    const country = state.filter.country;
    status.replaceChildren(
      ...(country ? [h("strong", {}, t(locale, "inCountry", { country: countryName(state, country) ?? country }))] : []),
      h("span", { class: "count" }, t(locale, "count", { n: filtered.length })),
      ...(country ? [chip(`× ${t(locale, "clearCountry")}`, false, () => update({ country: null }))] : []),
      ...(filtered.length ? [surprise] : []),
    );

    // 言語の一覧（地域ごと）
    list.replaceChildren();
    if (filtered.length === 0) list.append(h("p", { class: "empty" }, t(locale, "noResults")));
    for (const area of AREA_ORDER) {
      const inArea = filtered.filter((l) => l.area === area);
      if (inArea.length === 0) continue;
      list.append(
        h(
          "h2",
          { class: "area-title", style: `--hl: var(--area-${area})` },
          label(AREAS, area, locale),
          h("span", { class: "count" }, String(inArea.length)),
        ),
        h("div", { class: "grid" }, ...inArea.map((l) => card(state, l))),
      );
    }
  };
  showResults();

  const stats: [number, string][] = [
    [data.languages.length, t(locale, "languages")],
    [scripts.length, t(locale, "statScripts")],
    [families.length, t(locale, "statFamilies")],
    [state.byCountry.size, t(locale, "statCountries")],
  ];
  const hero = h(
    "section",
    { class: "hero" },
    h(
      "div",
      { class: "hero-text" },
      h("h1", {}, "langmap"),
      h("p", { class: "tagline" }, t(locale, "tagline")),
      h("ul", { class: "stats" }, ...stats.map(([n, text]) => h("li", {}, h("strong", {}, String(n)), h("span", {}, text)))),
    ),
    world,
    h(
      "div",
      { class: "legend" },
      h(
        "ul",
        { class: "legend-areas" },
        ...AREA_ORDER.map((area) => h("li", { style: `--hl: var(--area-${area})` }, label(AREAS, area, locale))),
      ),
      h("span", {}, t(locale, "legendNote")),
      h("span", { class: "hint" }, t(locale, "mapHint")),
    ),
  );

  // 文字の見本帳。漢字・かな・ハングルは、言語によって字の形が変わるので lang を付ける
  const glyphLang: Record<string, string> = { Hani: "zh", Jpan: "ja", Kore: "ko" };
  const tiles = h(
    "div",
    { class: "script-tiles", "data-scroll": "scripts" },
    ...scripts
      .map(([script, text]) => ({ script, text, languages: data.languages.filter((l) => l.script === script) }))
      .sort((a, b) => b.languages.length - a.languages.length || a.text.localeCompare(b.text, locale))
      .map(({ script, text, languages }) => {
        const pressed = state.filter.script === script;
        const title = `${text} — ${t(locale, "count", { n: languages.length })}`;
        const glyph = h("span", { class: "glyph", "aria-hidden": "true" }, SCRIPT_GLYPHS[script]);
        if (glyphLang[script]) glyph.lang = glyphLang[script];
        const tile = h(
          "button",
          {
            class: "script-tile",
            type: "button",
            "aria-pressed": String(pressed),
            "data-key": `script:${script}`,
            "aria-label": title,
            title,
            style: `--hl: var(--area-${dominantArea(languages, AREA_ORDER)})`,
          },
          glyph,
          h("span", { class: "script-name" }, text),
          h("span", { class: "count" }, String(languages.length)),
        );
        tile.addEventListener("click", () => {
          update({ script: pressed ? null : script });
          revealList();
        });
        return tile;
      }),
  );
  const scriptBook = h(
    "section",
    { class: "scripts" },
    h("div", { class: "scripts-head" }, h("h2", {}, t(locale, "scriptsTitle")), h("span", {}, t(locale, "scriptsHint"))),
    tiles,
    h(
      "a",
      { class: "letters-link", href: "#/letters" },
      h("span", { class: "letters-link-glyphs", "aria-hidden": "true" }, ...["ă", "ñ", "ø", "ž", "ї", "ң"].map((c) => h("span", {}, c))),
      h("span", { class: "letters-link-text" }, h("strong", {}, t(locale, "lettersTitle")), h("span", {}, t(locale, "lettersLead"))),
    ),
  );

  // 絞り込み
  const search = h("input", {
    id: "search",
    type: "search",
    placeholder: t(locale, "search"),
    "aria-label": t(locale, "search"),
    value: state.filter.query,
    "data-key": "search",
  });
  // 検索欄を作り直すと日本語の変換が切れるので、検索欄には触らず、結果だけを差し替える。
  // 変換中のひらがなでは言語名に当たらないので、確定まで待つ。確定のときの input は、Chrome では compositionend の前、
  // Safari では後に来るので、両方で絞り込む。input の isComposing は古い Safari に無いので、自分で覚える。
  // Android のキーボードは英字も変換中として送るので、半角の英数字と記号だけ（空も含む）なら、変換中でも絞り込む
  let composing = false;
  const applyQuery = () => {
    if (composing && !/^[ -~]*$/.test(search.value)) return;
    if (search.value === state.filter.query) return;
    state.filter = { ...state.filter, query: search.value };
    showResults();
    revealUnderControls();
  };
  search.addEventListener("compositionstart", () => {
    composing = true;
  });
  search.addEventListener("compositionend", () => {
    composing = false;
    applyQuery();
  });
  search.addEventListener("input", applyQuery);

  const areas = h(
    "div",
    { class: "chips", role: "group", "data-scroll": "areas" },
    chip(t(locale, "all"), !state.filter.area, () => update({ area: null }), undefined, "area:all"),
    ...AREA_ORDER.map((area) =>
      chip(
        label(AREAS, area, locale),
        state.filter.area === area,
        () => update({ area: state.filter.area === area ? null : area }),
        `var(--area-${area})`,
        `area:${area}`,
      ),
    ),
  );

  const controls = h(
    "section",
    { class: "controls" },
    search,
    areas,
    h(
      "div",
      { class: "selects" },
      select(families, state.filter.family, t(locale, "allFamilies"), "family", (v) => update({ family: v })),
      select(scripts, state.filter.script, t(locale, "allScripts"), "script", (v) => update({ script: v })),
    ),
  );

  root.replaceChildren(hero, scriptBook, controls, status, list);
}
