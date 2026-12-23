// 文字と言語の対応表のページ。縦に言語、横に字を並べ、字を押すと使う言語だけに絞る
import { name, type Language } from "./data";
import { h } from "./dom";
import { AREA_ORDER, FAMILIES, SCRIPTS, SCRIPT_GLYPHS, label, t, type Locale } from "./labels";
import { letterName } from "./letterNames";
import { LETTER_SCRIPTS, baseLetter, letterTable, lettersHash, toggleLetter, type LetterData, type LettersView } from "./letters";

interface Context {
  locale: Locale;
  languages: Language[];
  letters: LetterData;
}

/** 言語を語族でまとめる。地域の順に、同じ地域では言語の多い語族から並べる */
function byFamily(languages: Language[]): [string, Language[]][] {
  const groups = new Map<string, Language[]>();
  for (const l of languages) groups.set(l.family, [...(groups.get(l.family) ?? []), l]);
  const area = (group: Language[]) => {
    const order = ["europe", "eurasia", "middle-east", ...AREA_ORDER];
    return Math.min(...group.map((l) => order.indexOf(l.area)));
  };
  return [...groups].sort(([, a], [, b]) => area(a) - area(b) || b.length - a.length);
}

export function renderLetters(root: HTMLElement, context: Context, view: LettersView) {
  const { locale, languages, letters } = context;
  const table = letterTable(letters, view);
  const rows = languages.filter((l) => table.languages.has(l.code));

  // 押した字の列が画面の同じ所に残るよう、作り直す前の位置を覚えて横の送りを合わせる
  const show = (next: LettersView, anchor?: string) => {
    const find = () => (anchor ? root.querySelector<HTMLElement>(`button[data-letter="${CSS.escape(anchor)}"]`) : null);
    const before = find()?.getBoundingClientRect().left;
    const focused = document.activeElement instanceof HTMLElement && root.contains(document.activeElement);
    history.replaceState(null, "", lettersHash(next));
    renderLetters(root, context, next);
    const button = find();
    const scroller = root.querySelector<HTMLElement>(".letter-scroll");
    if (button && scroller && before !== undefined) scroller.scrollLeft += button.getBoundingClientRect().left - before;
    if (focused) (button ?? root.querySelector<HTMLElement>(".letter-tabs [aria-pressed=true]"))?.focus({ preventScroll: true });
  };
  const toggle = (letter: string) => show({ ...view, selected: toggleLetter(view.selected, letter) }, letter);

  const tabs = h(
    "div",
    { class: "letter-tabs", role: "group" },
    ...LETTER_SCRIPTS.map((script) => {
      const b = h(
        "button",
        { type: "button", "aria-pressed": String(script === view.script) },
        h("span", { class: "glyph", "aria-hidden": "true" }, SCRIPT_GLYPHS[script]),
        label(SCRIPTS, script, locale),
        h("span", { class: "count" }, String(Object.keys(letters.scripts[script].languages).length)),
      );
      b.addEventListener("click", () => show({ script, selected: [] }));
      return b;
    }),
  );

  const chips = view.selected.map((letter) => {
    const mark = letterName(letter, locale);
    const b = h(
      "button",
      { class: "letter-chip", type: "button", "aria-label": t(locale, "lettersRemove", { letter: mark ? `${letter} ${mark}` : letter }) },
      letter,
      mark && h("span", { class: "letter-name" }, mark),
      h("span", { "aria-hidden": "true" }, "×"),
    );
    b.addEventListener("click", () => toggle(letter));
    return b;
  });
  const clear = h("button", { class: "letter-clear", type: "button" }, t(locale, "lettersClear"));
  clear.addEventListener("click", () => show({ ...view, selected: [] }));
  const status = h(
    "div",
    { class: "letter-status" },
    ...(chips.length ? chips : [h("span", { class: "letter-pick" }, t(locale, "lettersPick"))]),
    h("span", { class: "count", role: "status" }, t(locale, "count", { n: rows.length })),
    chips.length > 0 && clear,
  );

  // 列の頭。もとの字が変わる所に線を引く
  const starts = table.columns.map(({ letter }, i) => i === 0 || baseLetter(letter) !== baseLetter(table.columns[i - 1].letter));
  const cellClass = (i: number, ...extra: (string | false)[]) =>
    [starts[i] && "start", view.selected.includes(table.columns[i].letter) && "picked", ...extra].filter(Boolean).join(" ");
  const head = h(
    "tr",
    {},
    h("th", { class: "corner", scope: "col" }, t(locale, "lettersColumn")),
    ...table.columns.map(({ letter, count }, i) => {
      const mark = letterName(letter, locale);
      const title = `${letter}${mark ? ` ${mark}` : ""} — ${t(locale, "count", { n: count })}`;
      const b = h(
        "button",
        { type: "button", "data-letter": letter, "aria-pressed": String(view.selected.includes(letter)), "aria-label": title, title },
        h("span", { class: "letter" }, letter),
        h("span", { class: "n" }, String(count)),
      );
      b.addEventListener("click", () => toggle(letter));
      return h("th", { class: cellClass(i), scope: "col" }, b);
    }),
  );

  const body = byFamily(rows).flatMap(([family, group]) => [
    h(
      "tr",
      { class: "family" },
      h("th", { scope: "rowgroup" }, label(FAMILIES, family, locale)),
      h("td", { colspan: String(table.columns.length) }),
    ),
    ...group.map((language) => {
      const own = table.languages.get(language.code)!;
      return h(
        "tr",
        { style: `--hl: var(--area-${language.area})` },
        h("th", { scope: "row" }, h("a", { href: `#/${language.code}` }, h("span", {}, name(language, locale)))),
        ...table.columns.map(({ letter }, i) => {
          const used = own.has(letter);
          const td = h("td", { class: cellClass(i, used && "used") }, used && letter);
          if (used) td.lang = language.code;
          return td;
        }),
      );
    }),
  ]);

  root.replaceChildren(
    h(
      "section",
      { class: "letters-page" },
      h("nav", { class: "detail-nav" }, h("a", { href: "#/" }, t(locale, "back"))),
      h("h1", {}, t(locale, "lettersTitle")),
      h("p", { class: "letters-hint" }, t(locale, "lettersHint")),
      h("div", { class: "letter-bar" }, tabs, status),
      rows.length
        ? h("div", { class: "letter-scroll" }, h("table", { class: "letter-table" }, h("thead", {}, head), h("tbody", {}, ...body)))
        : h("p", { class: "empty" }, t(locale, "noResults")),
      h("p", { class: "notice" }, t(locale, "lettersSource")),
    ),
  );

  // 字を選んだ URL で開いたときは、その字の列を見える所に出す
  const picked = root.querySelector<HTMLElement>("thead button[aria-pressed=true]");
  const corner = root.querySelector<HTMLElement>(".corner");
  const scroller = root.querySelector<HTMLElement>(".letter-scroll");
  if (picked && corner && scroller) {
    const left = picked.getBoundingClientRect().left - corner.getBoundingClientRect().right;
    if (left + picked.offsetWidth > scroller.clientWidth - corner.offsetWidth) scroller.scrollLeft = left - picked.offsetWidth * 2;
  }
}
