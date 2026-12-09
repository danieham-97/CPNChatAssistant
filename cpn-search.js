// Term lists refer to source URLs so reordering the catalog cannot change a match.
export function resourceVocabulary(index) {
  const byUrl = new Map(index.paths.map(path => ["https://cropprotectionnetwork.org/" + path, new Set()]));
  const rows = [...byUrl.values()];
  for (const [word, deltas] of Object.entries(index.terms)) {
    let row = 0;
    for (const delta of deltas) {
      row += delta;
      rows[row].add(word);
    }
  }
  return byUrl;
}

export function cpnSearchLink(topic) {
  const url = new URL("https://cropprotectionnetwork.org/library");
  if (topic.trim()) url.searchParams.set("q", topic.trim());
  return url.href;
}
