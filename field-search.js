// Only recognized crop and scouting terms enter a live query.
const crops = new Set(("corn soybean wheat tomato potato cotton rice barley oat rye sorghum alfalfa canola " +
  "sunflower peanut pea bean lentil chickpea onion garlic pepper grape apple pear peach cherry plum " +
  "orange citrus lemon banana cassava yam carrot beet sugarbeet radish lettuce cabbage kale broccoli " +
  "cucumber squash pumpkin zucchini melon watermelon strawberry blueberry raspberry avocado tobacco " +
  "cranberry millet flax hemp clover spinach eggplant pecan walnut sweetpotato turfgrass azalea boxwood pine coconut palm tuliptree viburnum mango olive sugarcane rose oak hibiscus orchid").split(" "));
const aliases = {
  insects:"insect", bugs:"bug", beetles:"beetle", aphids:"aphid", mites:"mite", larvae:"larva", nymphs:"nymph", eggs:"egg", caterpillars:"caterpillar", wings:"wing", tunnels:"tunnel",
  maize:"corn", soy:"soybean", soya:"soybean", soybeans:"soybean", tomatoes:"tomato", potatoes:"potato",
  cranberries:"cranberry", strawberries:"strawberry", blueberries:"blueberry", raspberries:"raspberry", cherries:"cherry",
  grey:"gray", foliage:"leaf", leaves:"leaf", leaflets:"leaf", spots:"spot", specks:"spot", spotting:"spot",
  lesions:"lesion", patches:"patch", streaks:"streak", stripes:"stripe", striped:"stripe", bands:"stripe",
  orangeish:"orange", yellowed:"yellow", yellowing:"yellow", chlorotic:"yellow", chlorosis:"yellow",
  browned:"brown", browning:"brown", wilted:"wilt", wilts:"wilt", wilting:"wilt", drooping:"wilt",
  curled:"curl", curling:"curl", curls:"curl", cupped:"curl", cupping:"curl", rolled:"roll", rolling:"roll",
  rotted:"rot", rotting:"rot", roots:"root", stems:"stem", stalks:"stalk", pods:"pod", seedlings:"seedling",
  holes:"hole", chewed:"chewing", stunting:"stunted", sticky:"sticky", moldy:"mold", mould:"mold",
  rings:"ring", pustules:"pustule", bumps:"bump", blisters:"blister", mottling:"mottled",
  blotches:"blotch", flecks:"fleck", dropped:"drop", dropping:"drop", shoots:"shoot", ears:"ear",
  flowers:"flower", tips:"tip", edges:"edge", yellowish:"yellow", grayish:"gray",
  purpling:"purple", bleaching:"bleached", scorched:"scorch", scorching:"scorch", veins:"vein",
};
const symptoms = new Set(("yellow tan brown black white purple pale orange gray red bleached dark mottled " +
  "spot lesion patch speckle stripe streak ring rectangular circular angular interveinal vein curl roll " +
  "wilt rot stunted sticky honeydew hole chewing ragged torn powdery fuzzy mold scorch burn necrosis " +
  "necrotic discoloration pustule bump blister cracked split deformed distorted shriveled defoliation " +
  "lodging dieback brittle drowned bronzing mosaic webbing blotch fleck drop elliptical oval cigar wavy soaked").split(" "));
const parts = new Set("leaf root stem stalk pod seedling ear fruit flower shoot tip edge lower upper".split(" "));
export function fieldWords(text) {
  const raw = String(text || "").toLowerCase().replace(/\bsoy\s+beans?\b/g,"soybean")
    .replace(/\bsweet potato(es)?\b/g,"sweetpotato").replace(/\bsugar beets?\b/g,"sugarbeet").match(/[a-z]+/g) || [];
  return [...new Set(raw.map(w => aliases[w] || (w.endsWith("s") && crops.has(w.slice(0,-1)) ? w.slice(0,-1) : w)))];
}
export function fieldTerms(text) {
  const words = fieldWords(text);
  // Orange is also a symptom color. Count it as a crop with an explicit crop cue.
  const hostPhrase=String(text || "").match(/\b(?:on|in)\s+(?:(?:my|our|the|a|an)\s+)?([a-z-]+)(?:\s+(?:plants?|trees?|leaves))?\b/i);
  const explicitHost=hostPhrase && fieldWords(hostPhrase[1]).find(w=>crops.has(w));
  const crop = explicitHost || words.find(w => crops.has(w) && (w !== "orange" || /orange (trees?|grove|crop)|on (?:my )?oranges?\b|^oranges?$/i.test(text))) || "";
  return {crop, signs: words.filter(w => symptoms.has(w) && w !== crop), parts: words.filter(w => parts.has(w))};
}
export function searchPlan(text, selectedCrop, previous, guide, fallback) {
  const found = fieldTerms(text);
  const questionWords = fieldWords(text);
  const named = guide && fieldWords(guide.title).every(word => questionWords.includes(word)) ? guide.title.toLowerCase() : "";
  const carry = previous && (!found.crop || found.crop === previous.crop) &&
    (/^(?:they|it|this|that|now|also|and|what about|what should|what can|how (?:do|should)|yes|no|looks|tell me more)\b/i.test(text.trim()) ||
     found.signs.length > 0 || (found.crop && fieldWords(text).length <= 4));
  const crop = found.crop || fieldTerms(selectedCrop).crop || (carry && previous.crop) || guide?.crop.toLowerCase() || "";
  const carrySigns = carry && !found.signs.length && !named;
  const signs = found.signs.length ? found.signs.slice(0,4) : carrySigns ? previous.signs : [];
  const parts = found.parts.length ? found.parts.slice(0,2) : carrySigns ? previous.parts : [];
  const catalogWords = fieldWords(fallback).filter(w => !crops.has(w) && !parts.includes(w));
  const specific = catalogWords.some(w => !symptoms.has(w) && w.length > 2);
  const label = named || (guide && !found.signs.length ? guide.title.toLowerCase() : "") ||
    (specific ? catalogWords.join(" ") : "");
  const topicWords = [...new Set([crop, ...fieldWords(label), ...signs, ...parts].filter(Boolean))];
  const topic = (crop || signs.length || label) ? topicWords.join(" ") : fallback;
  const groups = fieldWords(label).filter(w => w !== crop);
  const core = [...new Set([...groups, ...signs])];
  const broadSign = signs.find(w => !["yellow","tan","brown","black","white","purple","pale","orange","gray","red","dark"].includes(w)) || signs[0];
  const alternative = [...new Set([crop, ...fieldWords(label || broadSign)].filter(Boolean))].join(" ");
  return {topic, crop, signs, parts, core: core.length ? core : fieldWords(topic).filter(w => w !== crop),
    alternative: alternative !== topic ? alternative : ""};
}

// The four reviewed guides carry symptom descriptions that their titles omit.
export function guideSearchWords(guide) {
  return new Set(fieldWords([guide.crop, guide.title, ...guide.terms, guide.note, guide.caption].join(" ")));
}

// Symptom tags describe the scouting observations on the linked CPN encyclopedia pages.
export const symptomIndex = {
  "sudden-death-syndrome-of-soybean": "interveinal yellow brown leaf blotch vein root rot",
  "septoria-brown-spot-of-soybean": "lower leaf small irregular dark brown spot lesion yellow drop",
  "fungicide-phytotoxicity-on-soybean": "interveinal yellow brown vein leaf necrotic",
  "northern-corn-leaf-blight-of-corn": "lower leaf elliptical oval cigar lesion gray tan pale streak",
  "northern-corn-leaf-spot-of-corn": "leaf narrow tan lesion dark border",
  "gosss-wilt-of-corn": "leaf gray black water soaked wavy edge tan lesion brown fleck",
};
