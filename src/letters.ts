// 文字と言語の対応表のデータと、絞り込み

export type LetterScript = "Latn" | "Cyrl";
export const LETTER_SCRIPTS: readonly LetterScript[] = ["Latn", "Cyrl"];

/** 字の並びは、どれも空白で区切った文字列で持つ */
export interface LetterData {
  source: string;
  scripts: Record<LetterScript, { columns: string; languages: Record<string, string> }>;
}

export interface LettersView {
  script: LetterScript;
  /** 選んだ字。全部を使う言語だけを出す */
  selected: string[];
}

export interface LetterTable {
  /** 残った言語のどれかが使う字と、使う言語の数 */
  columns: { letter: string; count: number }[];
  /** 残った言語 → 使う字 */
  languages: Map<string, Set<string>>;
}

export function letterTable(data: LetterData, { script, selected }: LettersView): LetterTable {
  const { columns, languages } = data.scripts[script];
  const rows = new Map(
    Object.entries(languages)
      .map(([code, letters]): [string, Set<string>] => [code, new Set(letters.split(" "))])
      .filter(([, letters]) => selected.every((l) => letters.has(l))),
  );
  const counts = new Map<string, number>();
  for (const letters of rows.values()) for (const l of letters) counts.set(l, (counts.get(l) ?? 0) + 1);
  return {
    columns: columns
      .split(" ")
      .filter((l) => counts.has(l))
      .map((letter) => ({ letter, count: counts.get(letter)! })),
    languages: rows,
  };
}

export function toggleLetter(selected: string[], letter: string): string[] {
  return selected.includes(letter) ? selected.filter((l) => l !== letter) : [...selected, letter];
}

/** 列の区切りに使う、記号を除いたもとの字（ă → a） */
export function baseLetter(letter: string): string {
  return [...letter.normalize("NFD")][0];
}

/** #/letters/Latn/ă,ș を読む。対応表の URL でなければ null */
export function parseLettersHash(hash: string): LettersView | null {
  const [page, script, letters] = hash.replace(/^#\/?/, "").split("/");
  if (page !== "letters") return null;
  let selected: string[] = [];
  try {
    selected = [...new Set(decodeURIComponent(letters ?? "").normalize("NFC").split(",").filter(Boolean))];
  } catch {
    // 途中で切れた URL では、何も選んでいない表を出す
  }
  return { script: script === "Cyrl" ? "Cyrl" : "Latn", selected };
}

export function lettersHash({ script, selected }: LettersView): string {
  return `#/letters/${script}${selected.length ? `/${selected.map(encodeURIComponent).join(",")}` : ""}`;
}
