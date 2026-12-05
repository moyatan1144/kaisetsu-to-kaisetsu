// AI が書いた数式(LaTeX)の \ が消えるのを防ぐ。
// AI の答えは JSON で受け取るが、JSON では \f(改ページ)・\t(タブ)・\b・\r・\n(改行)が特別な文字になるため、
// \frac が「(改ページ)rac」、\text が「(タブ)ext」のように壊れてしまうことがある。

// \n で始まる LaTeX の命令(\neq など)。普通の改行のあとに日本語が続く場合と区別するため、決まったものだけ
const N_COMMANDS = "eqq?|e|abla|otin|ot|u|eg|mid|parallel|exists|leqq|geqq|subseteq|supseteq";

/** JSON.parse の前に使う: LaTeX の命令らしい \f \b \t \r \n を \\f などに直す */
export function escapeLatexInJson(raw: string): string {
  return raw
    // JSON で使えない \s(\sqrt)・\l(\leqq)・\u のあとが16進でない(\underline) などは、読めずに失敗するので \\ にする
    .replace(/(?<!\\)((?:\\\\)*)\\(?=[^"\\/bfnrtu]|u(?![0-9a-fA-F]{4}))/g, "$1\\\\")
    .replace(/(?<!\\)((?:\\\\)*)\\([fbtr])(?=[A-Za-z])/g, "$1\\\\$2")
    .replace(new RegExp(String.raw`(?<!\\)((?:\\\\)*)\\n(?=(?:${N_COMMANDS})(?![A-Za-z]))`, "g"), "$1\\\\n");
}

/** すでに壊れて保存された文字を直す(改ページ・バックスペースや、英字が続くタブ・復帰は LaTeX の命令だったもの) */
export function repairLatex(text: string): string {
  return text
    .replace(/\f/g, "\\f")
    .replace(/\x08/g, "\\b")
    .replace(/\t(?=[A-Za-z])/g, "\\t")
    .replace(/\r(?=[A-Za-z])/g, "\\r")
    // 改行のすぐあとに eq(≠)・eqq・abla・otin が続くのは、\neq などが壊れたもの
    .replace(/\n(?=(?:eqq?|abla|otin)(?![A-Za-z]))/g, "\\n");
}

/** 受け取った答えの中の文字列を、すべて repairLatex で直す */
export function repairLatexDeep<T>(value: T): T {
  if (typeof value === "string") return repairLatex(value) as T;
  if (Array.isArray(value)) return value.map(repairLatexDeep) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, repairLatexDeep(v)])) as T;
  }
  return value;
}
