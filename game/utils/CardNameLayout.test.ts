import assert from "node:assert/strict";
import { test } from "node:test";
import { fitTextScale, formatCardName } from "./CardNameLayout";

test("leaves short fighter names untouched on a single line", () => {
  for (const name of ["Goku", "Cell", "Batman", "Tanjiro", "Saitama", "Luffy"]) {
    assert.deepEqual(formatCardName(name, 12), { text: name, twoLines: false });
  }
});

test("wraps long multi-word names into two balanced lines preserving full text", () => {
  const gr = formatCardName("Motoqueiro Fantasma", 12);
  assert.equal(gr.twoLines, true);
  assert.equal(gr.text, "Motoqueiro\nFantasma");

  const kashimo = formatCardName("Hajime Kashimo", 12);
  assert.equal(kashimo.twoLines, true);
  assert.equal(kashimo.text, "Hajime\nKashimo");

  const doom = formatCardName("Doutor Destino", 12);
  assert.equal(doom.twoLines, true);
  assert.equal(doom.text, "Doutor\nDestino");

  const godDoom = formatCardName("Deus Imperador Destino", 12);
  assert.equal(godDoom.twoLines, true);
  assert.equal(godDoom.text.replace(/\n/g, " "), "Deus Imperador Destino");
});

test("fitTextScale shrinks only overflowing text and never enlarges short names", () => {
  assert.equal(fitTextScale(48, 74), 1);
  assert.equal(fitTextScale(74, 74), 1);
  assert.ok(Math.abs(fitTextScale(148, 74) - 0.5) < 1e-6);
});
