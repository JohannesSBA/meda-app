/** Tables as CSV files that spreadsheet programs open. Pure. */

/** Tells Excel the file is UTF-8; without it Amharic turns into gibberish. */
const BYTE_ORDER_MARK = "\uFEFF";

/** A cell a spreadsheet program would run as a formula, also after spaces or in full-width characters. */
const FORMULA = /^\s*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/;

/**
 * One cell. Text that would run as a formula gets an apostrophe in front, so words someone typed
 * into Meda can't do anything in the spreadsheet of whoever opens the file. Numbers stay numbers.
 */
function cell(value: string | number): string {
  const text = typeof value === "string" && FORMULA.test(value) ? `'${value}` : String(value);
  return /[",;\r\n\t]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  return BYTE_ORDER_MARK + rows.map((row) => `${row.map(cell).join(",")}\r\n`).join("");
}
