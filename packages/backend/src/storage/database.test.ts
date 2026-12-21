import { toPgPlaceholders } from "./database";

describe("toPgPlaceholders", () => {
  it("converts unquoted parameter markers sequentially while keeping quoted question marks", () => {
    const sql =
      "SELECT * FROM items WHERE label = 'why?''not' AND env = ? AND owner = ?";
    expect(toPgPlaceholders(sql)).toBe(
      "SELECT * FROM items WHERE label = 'why?''not' AND env = $1 AND owner = $2",
    );
  });
});
