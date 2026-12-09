import {looksLikeLocation} from "../extension.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  updateCase,
  emptyCase,
  candidateEntries,
  assessment,
} from "../field-case.js";
import { fieldTerms } from "../field-search.js";
const guide = JSON.parse(
  await readFile(new URL("../data/diagnostic-atlas.json", import.meta.url)),
);
test("clinical history retains observations and resets on another host", () => {
  let s = updateCase(
    emptyCase(),
    "My apple leaves have olive spots, no insects.",
  );
  s = updateCase(s, "Scattered, flowering, 3 of 20 plants, two days ago.");
  assert.equal(s.crop, "apple");
  assert.ok(s.excluded.includes("insect"));
  assert.equal(s.pattern, "scattered");
  assert.equal(s.stage, "flowering");
  assert.match(assessment(s, []).paragraphs[0].text, /15%/);
  assert.equal(updateCase(s, "My wheat is wilting").extent, "");
  assert.equal(
    fieldTerms("Could it be a potato beetle on my tomato?").crop,
    "tomato",
  );
});
test("named and scientific searches cite the source and provide management context", () => {
  const s = updateCase(emptyCase(), "My soybean leaves have spots.");
  const named = candidateEntries(guide, s, "Could this be frogeye leaf spot?");
  assert.equal(named[0].entry.id, "soybean-frogeye-leaf-spot");
  const scientific = guide.find((e) => e.crop === "soybean" && e.organism);
  assert.ok(
    candidateEntries(guide, s, scientific.organism).some((c) => c.named),
  );
  const out = assessment(s, [named[0].entry], { management: true });
  assert.ok(out.sources.some((x) => x.url.includes("frogeye")));
  assert.ok(
    out.paragraphs.some((p) => p.heading === "Management considerations"),
  );
});

test("a photo follow-up remains a field question during an office referral", () => {
  assert.equal(looksLikeLocation("Describe and interpret the visible features in my field photo."), false);
  assert.equal(looksLikeLocation("Ames, Iowa"), true);
});
