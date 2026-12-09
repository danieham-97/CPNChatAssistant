export const nationalDirectory = "https://npic.orst.edu/pest/countyext.html";
const stateFiles = new Map();
let stateNames;
export async function getStates() {
  if (!stateNames) {
    const r = await fetch(new URL("./data/extension/states.json", import.meta.url));
    if (!r.ok) throw new Error("Directory unavailable");
    stateNames = await r.json();
  }
  return stateNames;
}
export function directoryLink(code) {
  return code ? "https://npic.orst.edu/mlrDetail.html?lang=en&to=CEX&state=" + encodeURIComponent(code) + "#countyExtension" : nationalDirectory;
}
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
  .toLowerCase().replace(/\bst\.?\s/g,"saint ").replace(/[^a-z0-9]/g,"");
function countyKey(name) {
  return norm(name.replace(/\s+(county|parish|borough|census area|municipality|municipio)$/i,""));
}
function officeKey(name) {
  return countyKey(name.replace(/\s+(?:county\s+)?extension(?:\s+(?:office|service))?\s*$/i,""));
}
export function parseLocation(text, known, names) {
  let place = text.trim().replace(/^(?:i(?:['’]m| am| live)|we(?:['’]re| are| live)|my field is|my farm is)\s+(?:located\s+)?(?:in|near|from)\s+/i,"")
    .replace(/^(?:in|near|from)\s+/i,"").replace(/[.!?]+$/,"").trim();
  const aliases = Object.entries(names).flatMap(([code,name]) =>
    [name, code, ...(code === "DC" ? ["Washington D.C.", "Washington DC"] : [])].map(alias => ({code, alias})));
  aliases.sort((a,b) => b.alias.length - a.alias.length);
  for (const side of ["end", "start"]) {
    for (const {code,alias} of aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const end = new RegExp("(?:^|[\\s,]+)" + escaped + "$","i");
      if (side === "end" && end.test(place)) {
        const location = place.replace(end,"").replace(/(?:,|\s+in)\s*$/i,"").trim();
        return {code, place: location || known?.place || ""};
      }
      const start = new RegExp("^" + escaped + "\\s*[,;]\\s*", "i");
      if (side === "start" && start.test(place)) return {code, place: place.replace(start,"").trim()};
    }
  }
  return {code: known?.code || "", place};
}
export function looksLikeLocation(text) {
  return text.length <= 90 && /^[\p{L} .,'’;-]+$/u.test(text) &&
    !/\b(why|how|what|which|when|where|describe|interpret|compare|photo|features|diagnosis|lookalikes|thanks?|please|search|help|wilting|dying|leaves|recommend|spray|treat|disease|skip)\b/i.test(text);
}
function officeMatches(offices, county) {
  return offices.filter(o => officeKey(o.name) === countyKey(county));
}
export async function lookupOffice(code, place) {
  const names = await getStates();
  if (!names[code] || !place.trim()) return {code: names[code] ? code : "", place, form: true};
  try {
    if (!stateFiles.has(code)) {
      const r = await fetch(new URL("./data/extension/" + code + ".json", import.meta.url));
      if (!r.ok) throw new Error("Directory unavailable");
      stateFiles.set(code, await r.json());
    }
    const {offices, towns} = stateFiles.get(code);
    const explicit = /\b(county|parish|borough|census area|municipio)\s*$/i.test(place);
    const direct = officeMatches(offices, place);
    const counties = new Set();
    if (!explicit) {
      for (const [town, values] of Object.entries(towns)) {
        if (norm(town) === norm(place)) values.forEach(county => counties.add(county));
      }
    }
    let sameNameCounty;
    if (direct.length && counties.size && ![...counties].some(c => countyKey(c) === countyKey(place))) {
      sameNameCounty = direct[0].name.replace(/\s+Extension.*$/i, "").replace(/( Parish| Borough) County$/i, "$1");
    }
    if (counties.size > 1 || sameNameCounty) return {code, place, choices: [...counties].sort(), sameNameCounty};
    const county = [...counties][0] || place;
    let matches = officeMatches(offices, county);
    let officeTown = false;
    if (!matches.length && !explicit && !counties.size) {
      matches = offices.filter(o => norm(o.city) === norm(place));
      officeTown = !!matches.length;
    }
    if (matches.length) return {code, place, county, offices: matches, officeTown};
    if (["DC","RI","PR","GU","AS","MP"].includes(code) && offices.length === 1)
      return {code, place, statewide: true, offices};
    return {code, place, county, form: true, missing: true};
  } catch {
    return {code, place, form: true, unavailable: true};
  }
}
