let worker;
let active;
let ready = false;

export function stopAI() {
  worker?.terminate();
  worker = undefined;
  ready = false;
  if (active) active.reject(new Error("On-device AI stopped."));
}
export function aiReady() { return ready; }

function send(payload, progress) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => stopAI(), payload.type === "load" || payload.photo ? 600000 : 120000);
    function finish(callback, value) {
      clearTimeout(timer);
      active = undefined;
      callback(value);
    }
    active = {reject: reason => finish(reject, reason)};
    worker.onerror = () => stopAI();
    worker.onmessage = ({data}) => {
      if (data.type === "progress") { progress?.(data.loaded); return; }
      if (data.type === "error") { stopAI(); return; }
      ready = true;
      finish(resolve, data);
    };
    worker.postMessage(payload);
  });
}
export async function startAI(progress) {
  if (ready) return;
  worker = new Worker(new URL("./ai-worker.js", import.meta.url), {type: "module"});
  await send({type: "load"}, progress);
}
export function askAI(question, passages, photo, progress) {
  return send({type: "ask", question, passages, photo}, progress);
}
