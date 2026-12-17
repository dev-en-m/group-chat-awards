// Name coding: each member gets a code. The map from code to real name never leaves the browser.

export type CodeBook = { toCode: Map<string, string>; toName: Map<string, string> };

// 0 -> "A", 25 -> "Z", 26 -> "AA": enough codes for any group.
function letters(i: number): string {
  return i < 26 ? String.fromCharCode(65 + i) : letters(Math.floor(i / 26) - 1) + letters(i % 26);
}

// The most active member is "Member A". Ties go A to Z by name, so the codes never change between runs.
export function codeNames(authors: string[]): CodeBook {
  const counts = new Map<string, number>();
  for (const a of authors) counts.set(a, (counts.get(a) ?? 0) + 1);
  const ordered = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b));
  const toCode = new Map<string, string>();
  const toName = new Map<string, string>();
  ordered.forEach((name, i) => {
    toCode.set(name, `Member ${letters(i)}`);
    toName.set(`Member ${letters(i)}`, name);
  });
  return { toCode, toName };
}

// Put the real names back into the model's text, in the browser. "Member AB" is read before "Member A".
export function restoreNames(text: string, book: CodeBook): string {
  return text.replace(/Member [A-Z]{1,2}\b/g, (code) => book.toName.get(code) ?? code);
}