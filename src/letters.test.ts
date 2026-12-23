import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { LanguageData } from "./data";
import { LETTER_SCRIPTS, baseLetter, letterTable, lettersHash, parseLettersHash, toggleLetter, type LetterData } from "./letters";

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const letters = read("../public/data/letters.json") as LetterData;
const { languages } = read("../public/data/languages.json") as LanguageData;
const used = (code: string) => {
  const script = languages.find((l) => l.code === code)!.script as (typeof LETTER_SCRIPTS)[number];
  return new Set(letters.scripts[script].languages[code].split(" "));
};
const codes = (selected: string[], script = LETTER_SCRIPTS[0]) => [...letterTable(letters, { script, selected }).languages.keys()];

describe("letters.json", () => {
  it("ラテン文字とキリル文字の言語が、過不足なくある", () => {
    for (const script of LETTER_SCRIPTS) {
      const expected = languages.filter((l) => l.script === script).map((l) => l.code);
      expect(Object.keys(letters.scripts[script].languages).sort()).toEqual(expected.sort());
    }
  });

  it("見分け方のコツに挙げた字を、その言語が使う", () => {
    for (const l of languages.filter((l) => LETTER_SCRIPTS.some((s) => s === l.script))) {
      const own = used(l.code);
      for (const clue of l.clues?.letters ?? []) {
        // l·l の中黒や il- のハイフンは、字ではないので除く
        const clean = clue.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}]/gu, "");
        expect(own.has(clean) || [...clean].every((c) => own.has(c)), `${l.code} ${clue}`).toBe(true);
      }
    }
  });

  it("よく知られた言語の字が正しい", () => {
    expect([..."abcdefghijklmnopqrstuvwxyz"].every((c) => used("en").has(c))).toBe(true);
    expect(["ä", "ö", "ü", "ß"].every((c) => used("de").has(c))).toBe(true);
    expect(["ą", "ć", "ę", "ł", "ń", "ó", "ś", "ź", "ż"].every((c) => used("pl").has(c))).toBe(true);
    expect(used("es").has("ñ") && !used("es").has("ä")).toBe(true);
    expect(["ы", "э", "ё", "ъ"].every((c) => used("ru").has(c))).toBe(true);
    expect(["і", "ї", "є", "ґ"].every((c) => used("uk").has(c))).toBe(true);
    expect(used("uk").has("ы")).toBe(false);
  });
});

describe("対応表", () => {
  it("字を選ぶと、その字を使う言語だけが残る", () => {
    expect(codes(["ă"])).toEqual(expect.arrayContaining(["ro", "vi"]));
    expect(codes(["ă"])).not.toContain("fr");
  });

  it("続けて選ぶと、全部を使う言語に絞る", () => {
    expect(codes(["ă", "ț"])).toEqual(["ro"]);
  });

  it("残った言語が使わない字の列は出さない", () => {
    const { columns } = letterTable(letters, { script: "Latn", selected: ["ă", "ț"] });
    expect(columns.map((c) => c.letter)).toEqual(expect.arrayContaining(["a", "ă", "â", "î", "ș", "ț"]));
    expect(columns.some((c) => c.letter === "ñ")).toBe(false);
    expect(columns.every((c) => c.count === 1)).toBe(true);
  });

  it("同じ字をもう一度選ぶと外れる", () => {
    expect(toggleLetter(["a"], "ă")).toEqual(["a", "ă"]);
    expect(toggleLetter(["a", "ă"], "a")).toEqual(["ă"]);
  });

  it("記号の付いた字は、もとの字でまとまる", () => {
    expect([baseLetter("ấ"), baseLetter("ț"), baseLetter("ø")]).toEqual(["a", "t", "ø"]);
  });
});

describe("URL", () => {
  it("書いた URL を読むと、同じ選び方に戻る", () => {
    const view = { script: "Latn" as const, selected: ["ă", "ț"] };
    expect(parseLettersHash(lettersHash(view))).toEqual(view);
    expect(parseLettersHash("#/letters")).toEqual({ script: "Latn", selected: [] });
  });

  it("ほかのページの URL は読まず、壊れた URL では何も選ばない", () => {
    expect(parseLettersHash("#/ro")).toBeNull();
    expect(parseLettersHash("#/letters/Cyrl/%E0%A4%A")).toEqual({ script: "Cyrl", selected: [] });
  });
});
