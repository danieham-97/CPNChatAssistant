// Questions and photos are processed in this worker. Only model files leave the site origin.
const visionModel = "HuggingFaceTB/SmolVLM-256M-Instruct";
const visionRevision = "d039ab0d4b9311b617e8ffec1d06c8464364aeb3";
let lib, reader, model, processor;

function progressTracker() {
  const sizes = new Map();
  return event => {
    if (event.status !== "progress" || !event.file.endsWith(".onnx")) return;
    const mb = Math.floor(event.loaded / 1000000);
    if (mb <= (sizes.get(event.file) || 0)) return;
    sizes.set(event.file, mb);
    self.postMessage({type: "progress", loaded: [...sizes.values()].reduce((a,b) => a+b, 0)});
  };
}
async function loadReader() {
  lib = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.3/dist/transformers.min.js");
  lib.env.allowLocalModels = false;
  lib.env.backends.onnx.wasm.numThreads = 1;
  reader = await lib.pipeline("question-answering", "Xenova/distilbert-base-cased-distilled-squad", {
    device: "wasm", dtype: "q8", revision: "bdbb0a5e9c617c3c7ea9f3cbaf2be3ad871bcd7d",
    progress_callback: progressTracker(),
  });
}
async function describe(photo) {
  if (!model) {
    processor = await lib.AutoProcessor.from_pretrained(visionModel, {revision: visionRevision});
    model = await lib.AutoModelForVision2Seq.from_pretrained(visionModel, {
      revision: visionRevision, device: "wasm",
      dtype: {embed_tokens: "q8", vision_encoder: "q4", decoder_model_merged: "q4"},
      progress_callback: progressTracker(),
    });
  }
  const prompt = processor.apply_chat_template([{role: "user", content: [
    {type: "image"}, {type: "text", text: "Describe only the visible colors, shapes and patterns in this image in one short sentence. Do not identify a disease or prescribe treatment."}
  ]}], {add_generation_prompt: true});
  const inputs = await processor(prompt, [await lib.RawImage.fromURL(photo)], {do_image_splitting: false});
  const ids = await model.generate({...inputs, max_new_tokens: 42, do_sample: false, repetition_penalty: 1.15});
  return processor.tokenizer.batch_decode(ids.slice(null, [inputs.input_ids.dims.at(-1), null]), {skip_special_tokens: true})[0].trim();
}
async function readPassages(question, passages) {
  let best = {answer: "", index: -1, score: 0};
  for (const [index, passage] of passages.entries()) {
    const prediction = await reader(question, passage);
    const span = prediction.answer?.trim();
    // Return the actual source sentence. A title alone is never evidence.
    if (!span || prediction.score < 0.025 || prediction.score <= best.score) continue;
    const sentence = passage.match(/[^.!?]+(?:[.!?](?=\s|$)|$)/g)?.find(s => s.includes(span));
    if (sentence) best = {answer: sentence.trim(), index, score: prediction.score};
  }
  return best;
}
self.onmessage = async ({data}) => {
  try {
    if (data.type === "load") {
      await loadReader();
      self.postMessage({type: "ready"});
      return;
    }
    const result = await readPassages(data.question, data.passages);
    const observation = data.photo ? await describe(data.photo) : "";
    self.postMessage({type: "reply", ...result, observation});
  } catch {
    self.postMessage({type: "error"});
  }
};
