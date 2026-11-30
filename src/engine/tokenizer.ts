import type { Token, TokenType } from "./types";
import { EvalError } from "./types";

const KEYWORD_OPS = new Set(["and", "or", "not"]);
const TWO_CHAR_OPS = new Set(["==", "!=", "<=", ">=", "&&", "||"]);
const ONE_CHAR_OPS = new Set(["<", ">", "+", "-", "*", "/", "%", "!"]);

export function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const push = (type: TokenType, value: string, pos: number) =>
    tokens.push({ type, value, pos });

  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      const m = /^\d*\.?\d+/.exec(src.slice(i));
      if (!m) throw new EvalError(`位置 ${i}: 无法解析数字`);
      push("number", m[0], i);
      i += m[0].length;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      let out = "";
      while (j < src.length && src[j] !== quote) {
        if (src[j] === "\\" && j + 1 < src.length) {
          out += src[j + 1];
          j += 2;
        } else {
          out += src[j];
          j++;
        }
      }
      if (j >= src.length) throw new EvalError(`位置 ${i}: 字符串未闭合`);
      push("string", out, i);
      i = j + 1;
      continue;
    }
    if (ch === "@") {
      const m = /^@([A-Za-z_一-龥][\w一-龥]*)/.exec(src.slice(i));
      if (!m) throw new EvalError(`位置 ${i}: “@” 后应跟规则名`);
      push("ruleRef", m[1], i);
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_一-龥]/.test(ch)) {
      const m = /^[A-Za-z_一-龥][\w一-龥]*/.exec(src.slice(i))!;
      const word = m[0];
      if (KEYWORD_OPS.has(word)) push("op", word, i);
      else if (word === "true" || word === "false") push("ident", word, i);
      else push("ident", word, i);
      i += word.length;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (TWO_CHAR_OPS.has(two)) {
      push("op", two, i);
      i += 2;
      continue;
    }
    if (ONE_CHAR_OPS.has(ch)) {
      push("op", ch, i);
      i++;
      continue;
    }
    if (ch === "(") {
      push("lparen", ch, i);
      i++;
      continue;
    }
    if (ch === ")") {
      push("rparen", ch, i);
      i++;
      continue;
    }
    if (ch === "?") {
      push("question", ch, i);
      i++;
      continue;
    }
    if (ch === ":") {
      push("colon", ch, i);
      i++;
      continue;
    }
    throw new EvalError(`位置 ${i}: 无法识别的字符 “${ch}”`);
  }
  push("eof", "", src.length);
  return tokens;
}
