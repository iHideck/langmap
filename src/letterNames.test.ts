import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { letterName } from "./letterNames";
import { LETTER_SCRIPTS, type LetterData } from "./letters";

const letters = JSON.parse(readFileSync(new URL("../public/data/letters.json", import.meta.url), "utf8")) as LetterData;

describe("字の名前", () => {
  it("記号の名前を、日本語と英語で返す", () => {
    expect(letterName("à", "ja")).toBe("グレイヴ・アクセント");
    expect(letterName("à", "en")).toBe("grave accent");
    expect(letterName("ø", "ja")).toBe("ストローク（斜線）");
  });

  it("記号が重なる字は、全部の名前を返す", () => {
    expect(letterName("ấ", "ja")).toBe("サーカムフレックス＋アキュート・アクセント");
    expect(letterName("ɛ̃", "en")).toBe("open e + tilde");
  });

  it("ラトビア語の ķ と ģ はコンマ、トルコ語の ş はセディーユと呼ぶ", () => {
    expect(letterName("ķ", "en")).toBe("comma below");
    expect(letterName("ģ", "en")).toBe("comma above");
    expect(letterName("ş", "en")).toBe("cedilla");
  });

  it("普通の字には名前を出さず、表のほかの字には全て名前がある", () => {
    const plain = new Set("abcdefghijklmnopqrstuvwxyzабвгдежзиклмнопрстуфхцчшщъыьэюя");
    for (const script of LETTER_SCRIPTS) {
      for (const letter of letters.scripts[script].columns.split(" ")) {
        const parts = [...letter.normalize("NFD")].filter((c) => !plain.has(c)).length;
        expect(letterName(letter, "en")?.split(" + ").length ?? 0, letter).toBe(parts);
      }
    }
  });
});
