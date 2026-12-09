import {pipeline, env} from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.3/dist/transformers.min.js";
import {matchReference} from "./photo-id.js";

env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
self.onmessage = async ({data: photo}) => {
  try {
    const [extract, references] = await Promise.all([
      pipeline("image-feature-extraction", "Xenova/dinov2-small", {
        revision: "c2bb04a51fab207c420665f1946016107bffc701", dtype: "q8", device: "wasm",
        progress_callback: event => {
          if (event.status === "progress" && event.file.endsWith(".onnx"))
            self.postMessage({type: "progress", mb: Math.floor(event.loaded / 1000000)});
        },
      }),
      fetch(new URL("./data/photo-references.json", import.meta.url)).then(r => {
        if (!r.ok) throw new Error("Missing reference images");
        return r.json();
      }),
    ]);
    const features = await extract(photo);
    // The first token summarizes the complete image in the model's 384-dimensional space.
    const vector = features.data.subarray(0, features.dims.at(-1));
    self.postMessage({type: "result", guideId: matchReference(vector, references)});
  } catch {
    self.postMessage({type: "error"});
  }
};
