import test from "node:test";
import assert from "node:assert/strict";
import gameVersion from "../version.json";
import {
  ABOUT_FANGAME_NOTICE,
  ABOUT_LICENSE_DISCLAIMER,
  ABOUT_YOUTUBE_HANDLE,
  ABOUT_YOUTUBE_URL,
  getAboutSections,
  getAboutVersionLabel,
} from "./AboutContent.ts";

test("fangame notice clearly states unofficial, non-commercial, fan-made nature", () => {
  assert.match(ABOUT_FANGAME_NOTICE, /fangame gratuito e independente/i);
  assert.match(ABOUT_FANGAME_NOTICE, /sem fins lucrativos/i);
  assert.match(ABOUT_FANGAME_NOTICE, /Não é um jogo oficial/i);
  assert.match(ABOUT_FANGAME_NOTICE, /não possui afiliação/i);
  assert.match(ABOUT_FANGAME_NOTICE, /respectivos titulares/i);
});

test("license disclaimer explicitly rejects treating the notice as a license", () => {
  assert.match(ABOUT_LICENSE_DISCLAIMER, /não equivale a uma licença/i);
  assert.doesNotMatch(ABOUT_FANGAME_NOTICE, /licença oficial|autorizado pela/i);
});

test("sections sync version label with version.json and expose safe public YouTube link", () => {
  const expected = `V${gameVersion.major}.${gameVersion.minor}`;
  assert.equal(getAboutVersionLabel(), expected);
  assert.equal(ABOUT_YOUTUBE_HANDLE, "@RafaelDatsch");
  assert.equal(ABOUT_YOUTUBE_URL, "https://www.youtube.com/@RafaelDatsch");

  const sections = getAboutSections();
  assert.equal(sections.length, 3);
  const fullText = sections.flatMap((s) => [s.heading, ...s.paragraphs]).join("\n");
  assert.ok(fullText.includes(expected));
  assert.ok(fullText.includes("Phaser 3"));
  assert.ok(fullText.includes("React"));
  assert.ok(fullText.includes("TypeScript"));
  assert.ok(fullText.includes(ABOUT_YOUTUBE_HANDLE));
  // Ensure no private contact info or API secrets leak into UI text.
  assert.doesNotMatch(fullText, /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
  assert.doesNotMatch(fullText, /AIza|apiKey|firebaseio/i);
});
