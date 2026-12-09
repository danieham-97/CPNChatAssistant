import assert from "node:assert/strict";
import { test } from "node:test";
import { referenceScores, photoCandidates, wantsPhotoID } from "../photo-id.js";
import { readFile } from "node:fs/promises";

test("an identification request works for a fresh or retained photo", () => {
  assert.ok(wantsPhotoID("What is this?", false));
  assert.ok(wantsPhotoID("What pest is this on my corn?", true));
  assert.ok(wantsPhotoID("Can you identify the insect?", false));
  assert.ok(wantsPhotoID("Here is a picture of my field", true));
  assert.equal(
    wantsPhotoID("Describe the visible colors in this photo", true),
    false,
  );
  assert.equal(wantsPhotoID("Which treatment is recommended?", true), false);
  assert.equal(wantsPhotoID("Ames, Iowa", false), false);
});

test("the photo matcher abstains for controls, ambiguous hosts, and weak evidence", () => {
  const entries = [
    { id: "p", title: "Pest", kind: "Pest", crop: "corn" },
    { id: "q", title: "Other issue", kind: "Disease", crop: "wheat" },
  ];
  const refs = [
    ["p", [1, 0, 0]],
    ["other", [0, 1, 0]],
    ["q", [0, 0, 1]],
  ];
  const identify = (v, crop) =>
    photoCandidates(referenceScores(v, refs), entries, crop).entries.map(
      (e) => e.id,
    );
  assert.deepEqual(identify([1, 0, 0], "corn"), ["p"]);
  assert.deepEqual(identify([0, 1, 0], "corn"), []);
  assert.deepEqual(identify([0, 0, 1], "corn"), []);
  assert.deepEqual(identify([0, 0, 0], ""), []);
});
test("every supported entry has a labeled photo and a source", async () => {
  const load = async (path) =>
    JSON.parse(await readFile(new URL("../data/" + path, import.meta.url)));
  const atlas = await load("diagnostic-atlas.json");
  const manifest = await load("photo-atlas/index.json");
  const refs = (
    await Promise.all(manifest.map((f) => load("photo-atlas/" + f)))
  ).flat();
  const ids = new Set(refs.map(([id]) => id));
  assert.ok(ids.has("other"));
  for (const e of atlas) {
    assert.ok(ids.has(e.id));
    assert.ok(e.photos > 0);
    assert.ok(e.source.startsWith("https://"));
  }
  for (const [, v] of refs) assert.equal(Buffer.from(v, "base64").length, 384);
});
