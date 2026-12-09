// A match must be strong in absolute terms and separated from other conditions and controls.
export function matchReference(vector, references) {
  const magnitude = Math.hypot(...vector);
  if (!Number.isFinite(magnitude) || magnitude === 0) return null;
  const scores = new Map();
  for (const ref of references) {
    const values = ref.vector;
    if (values.length !== vector.length) continue;
    const dot = values.reduce((sum, x, i) => sum + x * vector[i], 0);
    const similarity = dot / (magnitude * Math.hypot(...values));
    const previous = scores.get(ref.group) ?? -1;
    if (similarity > previous) scores.set(ref.group, similarity);
  }
  const [best, next] = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  if (!next || best[0] === "other" || best[1] < 0.72 || best[1] - next[1] < 0.08) return null;
  return best[0];
}

export function wantsPhotoID(question, fresh) {
  const q = question.toLowerCase().replace(/[’']/g, "").trim();
  if (/\b(identify|identification|diagnos\w*|recognize)\b|\bwhat(?:s| is| could be| might be) (?:this|that|it|wrong|causing)\b|\b(?:what|which) (?:kind of |type of )?(?:pest|disease|bug|insect|infection|problem)\b|\b(?:is|could) (?:this|that|it) (?:be |a |an )?(?:[a-z]+ )?(?:aphid|blight|rust|pest|insect|disease|leaf spot)/.test(q)) return true;
  if (/\b(descri\w*|colou?rs?|treat\w*|management|spray|recommend\w*|article|report|search)\b/.test(q)) return false;
  return Boolean(fresh);
}

export async function analyzePhoto(photo, onProgress) {
  const worker = new Worker(new URL("./photo-id-worker.js", import.meta.url), {type: "module"});
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("Photo model timed out")), 240000);
      worker.onerror = () => reject(new Error("Photo model failed to load"));
      worker.onmessage = ({data}) => {
        if (data.type === "progress") onProgress(data.mb);
        else if (data.type === "result") resolve(data.guideId);
        else reject(new Error("Photo comparison unavailable"));
      };
      worker.postMessage(photo);
    });
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}
