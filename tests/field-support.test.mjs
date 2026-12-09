import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {test} from "node:test";
import {fieldTerms, searchPlan} from "../field-search.js";
import {getStates, lookupOffice, parseLocation} from "../extension.js";

// The production browser fetches the same packaged JSON files over HTTPS.
globalThis.fetch = async (url) => Response.json(JSON.parse(await readFile(url, "utf8")));

test("natural crop and symptom searches preserve crop across a follow-up", () => {
  const first = searchPlan("My soybean leaves are yellowing", "", null, null, "");
  assert.equal(first.topic, "soybean yellow leaf");
  const next = searchPlan("Now I see brown spots", "", first, null, "");
  assert.equal(next.topic, "soybean brown spot");
  const changed = searchPlan("My wheat is wilting", "", next, null, "");
  assert.equal(changed.topic, "wheat wilt");
  assert.deepEqual(fieldTerms("brown spots on maize leaves").signs, ["brown", "spot"]);
  assert.equal(searchPlan("the foliage is curling", "tomatoes", null, null, "").topic, "tomato curl leaf");
});

test("a symptom search uses the observed shape without assuming a disease name", () => {
  const guide = {crop: "Corn", title: "Gray leaf spot"};
  const plan = searchPlan("rectangular spots on my corn", "", null, guide, "");
  assert.equal(plan.topic, "corn rectangular spot");
  assert.ok(plan.alternative.includes("corn"));
});

test("referral accepts state first, state last, and location in two turns", async () => {
  const names = await getStates();
  assert.deepEqual(parseLocation("Indiana, PA", null, names), {code: "PA", place: "Indiana"});
  assert.deepEqual(parseLocation("Iowa, Ames", null, names), {code: "IA", place: "Ames"});
  const town = parseLocation("Des Moines", null, names);
  assert.deepEqual(parseLocation("Iowa", town, names), {code: "IA", place: "Des Moines"});
  const state = parseLocation("IA", null, names);
  assert.deepEqual(parseLocation("Ames", state, names), {code: "IA", place: "Ames"});
});

test("referral matches towns and counties, resolves ambiguity and handles gaps", async () => {
  const town = await lookupOffice("IA", "Ames");
  const county = await lookupOffice("IA", "Story County");
  assert.equal(town.offices[0].name, "Story County Extension");
  assert.deepEqual(town.offices, county.offices);
  assert.deepEqual((await lookupOffice("IA", "Des Moines")).choices, ["Polk County", "Warren County"]);
  assert.ok((await lookupOffice("IA", "Unlisted community")).missing);
  assert.equal((await lookupOffice("FL", "Gainesville")).offices[0].name, "Alachua County Extension");
});
