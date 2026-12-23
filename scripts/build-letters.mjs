// ラテン文字とキリル文字の言語が使う文字の一覧（public/data/letters.json）を作る。
//
//   npm run letters
//
// 文字は alphabets.json で決める。
// - alphabets に無い言語は、CLDR（cldr.ref の版）の exemplarCharacters を使い、add と remove で直す
// - alphabets にある言語（CLDR に無いもの）は、その並びをそのまま使う
// CLDR_DIR に CLDR の作業フォルダを指すと、ネットにつながずにそこから読む。
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = async (path) => JSON.parse(await readFile(join(root, path), "utf8"));
const config = await readJson("alphabets.json");
const { languages } = await readJson("public/data/languages.json");
const SCRIPTS = ["Latn", "Cyrl"];

async function load(path) {
  if (process.env.CLDR_DIR) return readFile(join(process.env.CLDR_DIR, path), "utf8").catch(() => null);
  const url = `https://raw.githubusercontent.com/${config.cldr.repository}/${config.cldr.ref}/${path}`;
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

/** UnicodeSet（[a b c-e {ch} \u0301]）を、書かれた単位の列にする */
function parseUnicodeSet(set) {
  const chars = [
    ...set
      .trim()
      .replace(/^\[|\]$/g, "")
      .replace(/\\u\{([0-9A-Fa-f]+)\}|\\u([0-9A-Fa-f]{4})/g, (_, a, b) => String.fromCodePoint(parseInt(a ?? b, 16))),
  ];
  const units = [];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (/\s/.test(c)) continue;
    if (c === "{") {
      const end = chars.indexOf("}", i);
      units.push(chars.slice(i + 1, end).join(""));
      i = end;
    } else if (c === "\\") {
      units.push(chars[++i]);
    } else if (c === "-" && units.length) {
      const last = chars[++i].codePointAt(0);
      for (let p = units.at(-1).codePointAt(0) + 1; p <= last; p++) units.push(String.fromCodePoint(p));
    } else {
      units.push(c);
    }
  }
  return units;
}

/** 1 つの字（ウズベク語の oʻ のような、字と修飾の字の組も）はそのまま、ch のような組は 1 字ずつに分ける */
function toLetters(units) {
  const letters = new Set();
  for (const raw of units) {
    // トルコ語などの İ の小文字は、CLDR では i と点の組で書かれる
    const unit = raw.normalize("NFC").toLowerCase().replace("i\u0307", "i").replaceAll("ꞌ", "ʼ");
    if (/^\p{L}[\p{M}\u02BB\u02B7]*$/u.test(unit)) letters.add(unit);
    else for (const part of unit.match(/[\p{L}--\p{Lm}]\p{M}*|\u02BC/gv) ?? []) letters.add(part);
  }
  return [...letters].filter((l) => /^(?!\p{Lm})|^\u02BC$/u.test(l));
}

async function fromCldr(language) {
  const alias = config.aliases[language.code];
  for (const dir of ["common", "exemplars"]) {
    for (const locale of [`${language.code}_${language.script}`, language.code, alias].filter(Boolean)) {
      const xml = await load(`${dir}/main/${locale}.xml`);
      const set = xml?.match(/<exemplarCharacters(?: draft="\w+")?>(.*?)<\//s)?.[1];
      if (set) return toLetters(parseUnicodeSet(set));
    }
  }
  throw new Error(`${language.code}: CLDR に文字の一覧が無い。alphabets.json の alphabets に書く`);
}

const split = (s = "") => s.normalize("NFC").split(" ").filter(Boolean);
const collator = new Intl.Collator("und");
// アポストロフィの形の字は、照合順では先頭に来るので末尾へ送る
const compare = (a, b) => Number(a === "ʼ") - Number(b === "ʼ") || collator.compare(a, b) || (a < b ? -1 : 1);

const out = { source: `CLDR ${config.cldr.ref}`, scripts: {} };
for (const script of SCRIPTS) {
  const byLanguage = {};
  for (const language of languages.filter((l) => l.script === script)) {
    const { code } = language;
    const own = config.alphabets[code];
    const remove = new Set(split(config.remove[code]));
    const letters = own ? split(own) : [...(await fromCldr(language)), ...split(config.add[code])].filter((l) => !remove.has(l));
    byLanguage[code] = [...new Set(letters)].sort(compare);
  }
  const columns = [...new Set(Object.values(byLanguage).flat())].sort(compare);
  out.scripts[script] = {
    columns: columns.join(" "),
    languages: Object.fromEntries(Object.entries(byLanguage).map(([code, letters]) => [code, letters.join(" ")])),
  };
  console.log(`${script}: ${Object.keys(byLanguage).length} 言語、${columns.length} 字`);
}
await writeFile(join(root, "public", "data", "letters.json"), `${JSON.stringify(out, null, 1)}\n`);
