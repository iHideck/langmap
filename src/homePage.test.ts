// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_FILTER, indexByCountry, type LanguageData } from "./data";
import { renderHome } from "./homePage";
import type { State } from "./state";

const data = JSON.parse(readFileSync("public/data/languages.json", "utf8")) as LanguageData;

let state: State;

const search = () => document.querySelector<HTMLInputElement>("#search")!;
const cards = () => [...document.querySelectorAll(".card .code")].map((e) => e.textContent);

/** 欄の文字を変えて、input を送る */
function type(value: string, isComposing = false) {
  search().value = value;
  search().dispatchEvent(new InputEvent("input", { bubbles: true, isComposing }));
}

const composition = (kind: "compositionstart" | "compositionend") =>
  search().dispatchEvent(new CompositionEvent(kind, { bubbles: true }));

beforeEach(() => {
  document.body.innerHTML = '<main id="app"></main>';
  state = {
    locale: "ja",
    data,
    byCode: new Map(data.languages.map((l) => [l.code, l])),
    byCountry: indexByCountry(data.languages),
    letters: null,
    atlas: { countries: new Map(), land: [], regions: new Map() },
    detailAtlas: null,
    filter: { ...EMPTY_FILTER },
  };
  const root = document.querySelector<HTMLElement>("#app")!;
  const render = () => renderHome(state, root, render);
  render();
});

describe("検索したときの送りの位置", () => {
  afterEach(() => vi.restoreAllMocks());

  /** happy-dom は配置を計算しないので、検索欄の下端と件数の行の上端を決めて打つ */
  function scrollsWhenTyping(position: string, controlsBottom: number, statusTop: number) {
    const controls = document.querySelector<HTMLElement>(".controls")!;
    controls.style.position = position;
    vi.spyOn(controls, "getBoundingClientRect").mockReturnValue({ bottom: controlsBottom } as DOMRect);
    vi.spyOn(document.querySelector(".status")!, "getBoundingClientRect").mockReturnValue({ top: statusTop } as DOMRect);
    const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    type("german");
    return scrollBy.mock.calls.map(([options]) => options);
  }

  it("件数の行が検索欄の下に隠れていたら、検索欄のすぐ下まで戻す", () => {
    expect(scrollsWhenTyping("sticky", 218, -3393)).toEqual([{ top: -3611, behavior: "instant" }]);
  });

  it("もう見えているときは動かさない", () => {
    expect(scrollsWhenTyping("sticky", 218, 222)).toEqual([]);
  });

  it("検索欄が画面の上に付かない幅では動かさない", () => {
    expect(scrollsWhenTyping("static", -100, -200)).toEqual([]);
  });
});

describe("検索欄", () => {
  it("打っても、検索欄とその親を作り直さずに、一覧と件数を絞り込む", () => {
    const before = search();
    const parent = before.parentElement;
    type("german");
    expect(search()).toBe(before);
    expect(search().parentElement).toBe(parent);
    expect(cards()).toContain("de");
    expect(cards().length).toBeLessThan(10);
    expect(document.querySelector(".status .count")!.textContent).toContain(String(cards().length));
    type("");
    expect(search()).toBe(before);
    expect(cards()).toHaveLength(data.languages.length);
  });

  it("変換中は一覧を変えず、確定で絞り込む（Chrome の順: input → compositionend）", () => {
    const before = search();
    composition("compositionstart");
    for (const text of ["ド", "ドイ", "ドイツ"]) {
      type(text, true);
      expect(cards()).toHaveLength(data.languages.length);
    }
    composition("compositionend");
    expect(cards()).toContain("de");
    expect(cards().length).toBeLessThan(10);
    expect(search()).toBe(before);
    expect(search().value).toBe("ドイツ");
  });

  it("変換中でも、半角の英数字と記号だけなら 1 文字ごとに絞り込み、空にすると戻る（Android のキーボード）", () => {
    const before = search();
    composition("compositionstart");
    const counts = ["g", "ge", "ger", ""].map((text) => {
      type(text, true);
      return cards().length;
    });
    expect(counts).toEqual([69, 6, 5, data.languages.length]);
    expect(search()).toBe(before);
  });

  it("変換中に全角の英字・かな・漢字が入っている間は、半角の英字が混ざっても確定を待つ", () => {
    composition("compositionstart");
    for (const text of ["ｎ", "に", "にｈ", "にh", "にほんご", "日本語"]) {
      type(text, true);
      expect(cards()).toHaveLength(data.languages.length);
    }
    composition("compositionend");
    expect(cards()).toEqual(["ja"]);
  });

  it("compositionend のあとに最後の input が来ても、最後の文字で絞り込む（Safari の順）", () => {
    composition("compositionstart");
    type("どいつ", true);
    composition("compositionend");
    type("ドイツ");
    expect(cards()).toContain("de");
    expect(state.filter.query).toBe("ドイツ");
  });

  it("検索したまま地域のチップを押しても、検索の文字が残り、両方で絞り込む", () => {
    type("ドイツ");
    document.querySelector<HTMLElement>('[data-key="area:africa"]')!.click();
    expect(search().value).toBe("ドイツ");
    expect(cards()).toEqual([]);
    type("");
    expect(cards()).toHaveLength(data.languages.filter((l) => l.area === "africa").length);
  });
});
