import assert from "node:assert/strict";
import {test} from "node:test";
import {matchReference, wantsPhotoID} from "../photo-id.js";
import {readFile} from "node:fs/promises";

test("an identification request works for a fresh or retained photo", () => {
  assert.ok(wantsPhotoID("What is this?", false));
  assert.ok(wantsPhotoID("What pest is this on my corn?", true));
  assert.ok(wantsPhotoID("Can you identify the insect?", false));
  assert.ok(wantsPhotoID("Here is a picture of my field", true));
  assert.equal(wantsPhotoID("Describe the visible colors in this photo", true), false);
  assert.equal(wantsPhotoID("Which treatment is recommended?", true), false);
  assert.equal(wantsPhotoID("Ames, Iowa", false), false);
});

test("the photo matcher rejects weak, ambiguous and out-of-guide images", () => {
  const refs = [{group:"pest", vector:[1,0,0]}, {group:"other", vector:[0,1,0]}];
  assert.equal(matchReference([0,0,1], refs), null);
  assert.equal(matchReference([1,1,0], refs), null);
  assert.equal(matchReference([0,1,0], refs), null);
  assert.equal(matchReference([0,0,0], refs), null);
  assert.equal(matchReference([0.99,0.1,0], refs), "pest");
});

test("all bundled guide images have usable model references and comparison controls", async () => {
  const load = async file => JSON.parse(await readFile(new URL("../data/" + file, import.meta.url)));
  const [refs,guides] = await Promise.all([load("photo-references.json"),load("guides.json")]);
  for (const ref of refs) assert.equal(ref.vector.length, 384);
  for (const guide of guides) {
    const exemplar = refs.find(ref => ref.group === guide.id);
    assert.equal(matchReference(exemplar.vector, refs), guide.id);
  }
  const control = refs.find(ref => ref.group === "other");
  assert.equal(matchReference(control.vector, refs), null);
});
