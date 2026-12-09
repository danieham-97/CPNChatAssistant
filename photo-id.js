// Rank labeled references and healthy or lookalike controls in the same space.
export function referenceScores(vector, references) {
  const magnitude = Math.hypot(...vector);
  if (!Number.isFinite(magnitude) || !magnitude) return [];
  const scores = new Map();
  for (const [id, values] of references) {
    if (values.length !== vector.length) continue;
    let dot = 0,
      norm = 0;
    for (let i = 0; i < vector.length; i++) {
      dot += values[i] * vector[i];
      norm += values[i] * values[i];
    }
    if (!norm) continue;
    const similarity = dot / (magnitude * Math.sqrt(norm));
    const pair = scores.get(id) || [-1, -1];
    if (similarity > pair[0]) {
      pair[1] = pair[0];
      pair[0] = similarity;
    } else if (similarity > pair[1]) pair[1] = similarity;
    scores.set(id, pair);
  }
  return [...scores]
    .map(([id, [best, second]]) => [id, best, second])
    .sort((a, b) => b[1] - a[1]);
}
export function diagnosticFamily(e) {
  const t = e.title.toLowerCase();
  if (e.kind === "Pest") {
    if (
      /caterpillar|armyworm|earworm|budworm|cutworm|hornworm|looper|cloverworm|cabbageworm|webworm/.test(
        t,
      )
    )
      return "Leaf-feeding caterpillars";
    if (
      /aphid|whitefly|scale|psyllid|thrips|lace bug|leafhopper|mealybug/.test(t)
    )
      return "Sap-feeding insects";
    if (/beetle|weevil|curculio/.test(t)) return "Beetles or weevils";
    if (/stink bug/.test(t)) return "Stink bugs";
    if (/borer|leafminer|pinworm|tuberworm/.test(t))
      return "Mining or boring insects";
    return "";
  }
  if (/ear rot|ear mold/.test(t)) return "Ear rots";
  if (
    /leaf spot|leaf blight|tan spot|leaf streak|leaf scorch|leaf blotch|frogeye|anthracnose/.test(
      t,
    )
  )
    return "Leaf spots and blights";
  if (/mosaic|dwarf|mottle|vein necrosis|yellow leaf curl/.test(t))
    return "Mosaic or discoloration symptoms";
  if (/root rot|wilt|crown rot/.test(t)) return "Root, crown or wilt problems";
  if (/rust/.test(t)) return "Rust-like symptoms";
  return "";
}
export function photoCandidates(scores, entries, crop) {
  const guide = new Map(entries.filter(e => e.photos !== 0).map((e) => [e.id, e]));
  const control = scores.find(([id]) => id === "other")?.[1] ?? -1;
  const eligible = scores.filter(
    ([id]) => guide.has(id) && (!crop || guide.get(id).crop === crop),
  );
  const none = { entries: [], family: "" };
  if (!eligible.length) return none;
  const [id, score, second] = eligible[0];
  if (score < 0.65 || score - control < 0.045) return none;
  const incompatible = scores.find(
    ([key]) =>
      guide.has(key) &&
      guide.get(key).crop !== crop &&
      guide.get(key).title.toLowerCase() !== guide.get(id).title.toLowerCase(),
  );
  if (crop && incompatible && incompatible[1] > score + 0.015) return none;
  const family = diagnosticFamily(guide.get(id));
  const familyPool = eligible.slice(0, 4).filter(([, s]) => s >= score - 0.085);
  const sameFamily = familyPool.filter(
    ([key]) => diagnosticFamily(guide.get(key)) === family,
  );
  const broad =
    family && sameFamily.length >= 3 && sameFamily.length === familyPool.length
      ? {
          entries: [],
          family,
          examples: sameFamily.slice(0, 3).map(([key]) => guide.get(key)),
        }
      : none;
  if (score < 0.72 || score - control < 0.055) return broad;
  const margin = score - Math.max(eligible[1]?.[1] ?? -1, control);
  if (margin >= 0.085 && (score >= 0.9 || (score >= 0.81 && second >= 0.76)))
    return { entries: [guide.get(id)], family: "" };
  const nearby = eligible.filter(([, s]) => s >= 0.7 && s >= score - 0.095);
  if (
    nearby.length >= 2 &&
    family &&
    nearby
      .slice(0, 3)
      .every(([key]) => diagnosticFamily(guide.get(key)) === family)
  ) {
    return {
      entries: nearby.slice(0, 3).map(([key]) => guide.get(key)),
      family,
    };
  }
  if (score >= 0.78 && nearby.length >= 2 && nearby.length <= 3)
    return { entries: nearby.map(([key]) => guide.get(key)), family: "" };
  return none;
}
export function wantsPhotoID(question, fresh) {
  const q = question.toLowerCase().replace(/[’']/g, "").trim();
  if (
    /\b(identify|identification|diagnos\w*|recognize)\b|\bwhat(?:s| is| could be| might be) (?:this|that|it|wrong|causing)\b|\b(?:what|which) (?:kind of |type of )?(?:pest|disease|bug|insect|infection|problem)\b|\b(?:is|could) (?:this|that|it) (?:be |a |an )?(?:[a-z]+ )?(?:aphid|blight|rust|pest|insect|disease|leaf spot)/.test(
      q,
    )
  )
    return true;
  if (
    /\b(descri\w*|colou?rs?|treat\w*|management|spray|recommend\w*|article|report|search)\b/.test(
      q,
    )
  )
    return false;
  return Boolean(fresh);
}

export async function analyzePhoto(photo, onProgress) {
  const worker = new Worker(new URL("./photo-id-worker.js", import.meta.url), {
    type: "module",
  });
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error("Photo model timed out")),
        240000,
      );
      worker.onerror = () => reject(new Error("Photo model failed to load"));
      worker.onmessage = ({ data }) => {
        if (data.type === "progress") onProgress(data.mb);
        else if (data.type === "result") resolve(data.scores);
        else reject(new Error("Photo comparison unavailable"));
      };
      worker.postMessage(photo);
    });
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}
