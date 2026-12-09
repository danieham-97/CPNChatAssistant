import {
  pipeline,
  env,
} from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.3/dist/transformers.min.js";
import { referenceScores } from "./photo-id.js";

env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
async function readJSON(name) {
  const response = await fetch(
    new URL("./data/photo-atlas/" + name, import.meta.url),
  );
  if (!response.ok) throw new Error("Photo references unavailable");
  return response.json();
}
async function loadReferences() {
  const files = await readJSON("index.json");
  const shards = await Promise.all(files.map(readJSON));
  return shards.flat().map(([id, encoded]) => {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    return [id, new Int8Array(bytes.buffer)];
  });
}
self.onmessage = async ({ data: photo }) => {
  try {
    const [extract, references] = await Promise.all([
      pipeline("image-feature-extraction", "Xenova/dinov2-small", {
        revision: "c2bb04a51fab207c420665f1946016107bffc701",
        dtype: "q8",
        device: "wasm",
        progress_callback: (event) => {
          if (event.status === "progress" && event.file.endsWith(".onnx"))
            self.postMessage({
              type: "progress",
              mb: Math.floor(event.loaded / 1000000),
            });
        },
      }),
      loadReferences(),
    ]);
    const features = await extract(photo);
    // The first token summarizes the complete image in the model's 384-dimensional space.
    const vector = features.data.subarray(0, features.dims.at(-1));
    self.postMessage({
      type: "result",
      scores: referenceScores(vector, references),
    });
  } catch {
    self.postMessage({ type: "error" });
  }
};
