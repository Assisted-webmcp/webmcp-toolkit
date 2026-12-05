// Default on-page confirmation prompt (REQ-3). Needs a DOM.
// Styles come from the site: it uses the classes confirm-backdrop, confirm, who, actions, btn.
// Pass your own `confirmUI` to createGuard() to replace it.

export function confirmOnPage({ title, body }, { signal } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "confirm-backdrop";
    wrap.innerHTML = `<div class="confirm" role="dialog" aria-modal="true" aria-labelledby="cTitle">
      <div class="who">Request from an AI agent</div><h2 id="cTitle"></h2><p id="cBody"></p>
      <div class="actions"><button class="btn secondary" id="cNo">Decline</button><button class="btn" id="cYes">Approve</button></div></div>`;
    wrap.querySelector("#cTitle").textContent = title;
    wrap.querySelector("#cBody").textContent = body;
    document.body.appendChild(wrap);
    // A cancelled call closes the prompt.
    const abort = () => done(false);
    const done = (v) => { signal?.removeEventListener("abort", abort); wrap.remove(); resolve(v); };
    signal?.addEventListener("abort", abort);
    wrap.querySelector("#cYes").onclick = () => done(true);
    wrap.querySelector("#cNo").onclick = () => done(false);
    wrap.querySelector("#cYes").focus();
  });
}
