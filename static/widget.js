/* Add this script to a CPN page to open the hosted assistant in a panel. */
(() => {
  const script = document.currentScript;
  if (
    !script ||
    !script.src ||
    document.getElementById("cpn-field-guide-widget")
  )
    return;
  const source = new URL("./", script.src);
  source.searchParams.set("embed", "1");
  const host = document.createElement("div");
  host.id = "cpn-field-guide-widget";
  const root = host.attachShadow({ mode: "open" });
  const css = document.createElement("style");
  css.textContent = `
    :host{all:initial;position:fixed;z-index:2147483000;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));font:650 1rem/1.45 "Avenir Next",system-ui,sans-serif;color:#202a26}
    [hidden]{display:none!important}button{font:inherit;cursor:pointer;min-height:44px}
    .open{border:2px solid #00572f;border-bottom:4px solid #e4a923;background:#00572f;color:white;border-radius:5px;padding:.55rem 1rem;box-shadow:0 2px 10px #0003}
    .panel{position:fixed;inset:auto max(.75rem,env(safe-area-inset-right)) max(.75rem,env(safe-area-inset-bottom)) auto;margin:0;box-sizing:border-box;padding:0;background:white;width:min(34rem,calc(100vw - 1.5rem));height:min(48rem,calc(100dvh - 1.5rem));max-height:calc(100dvh - 1.5rem);max-width:calc(100vw - 1.5rem);border:1px solid #65726a;border-top:4px solid #e4a923;border-radius:5px;box-shadow:0 8px 48px #102c2440;overflow:hidden}
    .panel[open]{display:flex;flex-direction:column}.panel::backdrop{background:#10221866}
    .head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.4rem .8rem;background:#00572f;color:white}
    .close{background:none;color:white;border:1px solid white;border-radius:4px;padding:.3rem .65rem;font-size:.95rem}
    iframe{border:0;width:100%;flex:1;min-height:0}button:focus-visible{outline:3px solid #153b91;outline-offset:3px;box-shadow:0 0 0 3px white}
    @media(forced-colors:active){.open,.head,.close,.panel{border:1px solid ButtonText}button:focus-visible{outline-color:Highlight}}
  `;
  const panel = document.createElement("dialog");
  panel.id = "cpn-fg-panel";
  panel.className = "panel";
  panel.setAttribute("aria-label", "Crop Protection Network Field Guide");
  const head = document.createElement("div");
  head.className = "head";
  head.append("Field Guide");
  const close = document.createElement("button");
  close.type = "button";
  close.className = "close";
  close.textContent = "Close";
  head.append(close);
  const launch = document.createElement("button");
  launch.type = "button";
  launch.className = "open";
  launch.textContent = "Ask Field Guide";
  launch.setAttribute("aria-expanded", "false");
  launch.setAttribute("aria-controls", panel.id);
  launch.setAttribute("aria-haspopup", "dialog");
  const frame = document.createElement("iframe");
  frame.title = "Crop protection chat and photo comparisons";
  frame.referrerPolicy = "no-referrer";
  panel.append(head, frame);
  root.append(css, panel, launch);
  panel.addEventListener("close", () => {
    launch.hidden = false;
    launch.setAttribute("aria-expanded", "false");
    launch.focus();
  });
  launch.onclick = () => {
    if (!frame.hasAttribute("src")) frame.src = source.href;
    panel.showModal();
    launch.hidden = true;
    launch.setAttribute("aria-expanded", "true");
    close.focus();
  };
  close.onclick = () => panel.close();
  window.addEventListener("message", (e) => {
    if (
      panel.open &&
      e.source === frame.contentWindow &&
      e.origin === source.origin &&
      e.data === "cpn-field-guide:close"
    )
      panel.close();
  });
  (document.body || document.documentElement).append(host);
})();
