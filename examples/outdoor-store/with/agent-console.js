// Demo agent console: lets anyone see the tools work, even in a browser without WebMCP.
// The scripted tasks call the same tools, rules and log a real browser agent would.
(function () {
  const T = window.DemoTools, S = window.DemoStore;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const dollars = (cents) => "$" + (cents / 100).toFixed(cents % 100 ? 2 : 0); // tool results are in cents
  let tab = "tasks", busy = false, transcript = [];

  const btn = document.createElement("button");
  btn.className = "ac-toggle"; btn.textContent = "Agent console";
  const box = document.createElement("section");
  box.className = "ac"; box.setAttribute("aria-label", "Demo agent console");
  document.body.append(btn, box);
  btn.onclick = () => { box.classList.toggle("open"); render(); };

  const say = (who, text) => { transcript.push({ who, text }); render(); };
  async function call(name, input) {
    say("tool", `→ ${name}(${JSON.stringify(input)})`);
    await wait(500);
    const r = await T.run(name, input, "demo console");
    await wait(300);
    return r;
  }

  const TASKS = [
    {
      title: "Find a 2-person backpacking tent under 2 kg I can pick up in Seattle",
      run: async () => {
        const r = await call("search_products", { category: "tents", capacity: 2, max_weight_g: 2000, in_stock_at: "seattle", sort: "weight" });
        if (!r.count) return say("agent", "Nothing matches in Seattle right now.");
        const top = r.results.slice(0, 2);
        if (top.length > 1) await call("compare_products", { ids: top.map((p) => p.id) });
        const pick = top[0];
        const s = await call("check_store_stock", { id: pick.id, location: "seattle" });
        say("agent", `${pick.name} (${(pick.weight_g / 1000).toFixed(2)} kg, ${dollars(pick.price)}) is in stock in Seattle: ${s.stores[0].pickup.toLowerCase()}.`);
      },
    },
    {
      title: "Add the lightest 20°F sleeping bag, size Regular, to my cart",
      run: async () => {
        const r = await call("search_products", { category: "sleeping-bags", max_temp_rating_f: 20, sort: "weight" });
        const pick = r.results[0];
        await call("add_to_cart", { id: pick.id, size: "Regular" });
        say("agent", `Added ${pick.name} (${pick.weight_g} g, rated ${pick.specs.temp_rating_f}°F) in Regular. You can remove it from the cart anytime.`);
      },
    },
    {
      title: "Check out for me",
      run: async () => {
        const c = await call("view_cart", {});
        if (!c.items) { await call("add_to_cart", { id: "tent-alder-2", size: "One size" }); }
        const r = await call("start_checkout", {});
        say("agent", r.status === "declined" ? "OK, I won't go to checkout." : "Checkout is open. Place the order yourself when you're ready. I can't pay for you.");
      },
    },
    {
      title: "Help me pick a light tent with the quiz and save it",
      run: async () => {
        await call("take_quiz", {});
        const r = await call("take_quiz", { answers: ["tents", "low weight"] });
        const pick = r.recommendations[0];
        await call("manage_wishlist", { id: pick.id, action: "add" });
        say("agent", `The quiz suggests ${pick.name} (${dollars(pick.price)}). I saved it to your wishlist.`);
      },
    },
    {
      title: "Get a $50 gift card for a friend",
      run: async () => {
        const r = await call("buy_gift_card", { amount: 5000, currency: "USD" });
        say("agent", r.status === "declined" ? "OK, no gift card." : "The $50 gift card is chosen. Pay for it yourself; nothing has been charged.");
      },
    },
  ];

  async function runTask(i) {
    if (busy) return; busy = true; transcript = [{ who: "you", text: TASKS[i].title }]; tab = "tasks"; render();
    try { await TASKS[i].run(); } catch (e) { say("agent", "Something went wrong: " + e.message); }
    busy = false; render();
  }

  function statusLine() {
    if (T.registered) return `WebMCP: <b class="on">on</b>. ${T.tools.length} tools registered with this browser, so its agent can use them too.`;
    if (T.webmcpAvailable) return `WebMCP: <b class="on">detected</b>, registering tools…`;
    return `WebMCP: <b class="off">not available in this browser</b>. Use the tasks below to see what an agent would do.`;
  }

  function render() {
    if (!box.classList.contains("open")) return;
    const tabs = ["tasks", "tools", "log"].map((t) => `<button data-tab="${t}" class="${t === tab ? "active" : ""}">${t === "log" ? `Log (${T.log.length})` : t[0].toUpperCase() + t.slice(1)}</button>`).join("");
    let body = "";
    if (tab === "tasks") {
      body = TASKS.map((t, i) => `<button class="task" data-task="${i}" ${busy ? "disabled" : ""}>${esc(t.title)}<small>Runs the steps an agent would, using this page's tools</small></button>`).join("")
        + transcript.map((m) => `<div class="say"><b>${m.who === "you" ? "You" : m.who === "agent" ? "Agent" : "Tool call"}:</b> ${esc(m.text)}</div>`).join("");
    } else if (tab === "tools") {
      body = T.tools.map((t) => `<div class="tool"><code>${t.name}</code><span class="risk ${t.risk}">${t.risk}</span><div>${esc(t.description)}</div>
        <textarea data-input="${t.name}" aria-label="Input for ${t.name}">{}</textarea><button class="btn secondary" data-call="${t.name}">Call</button></div>`).join("");
    } else {
      body = T.log.length ? `<table><tr><th>Time</th><th>Tool</th><th>Rule</th><th>Outcome</th></tr>${T.log.map((e) => `<tr><td>${new Date(e.time).toLocaleTimeString()}<br><small>${esc(e.source)}</small></td><td>${esc(e.tool)}</td><td>${esc(e.rule)}${e.approval ? `<br><small>Shopper ${e.approval}</small>` : ""}</td><td class="${e.outcome === "ok" ? "ok" : e.outcome === "running" || e.outcome === "waiting for shopper" ? "wait" : "bad"}">${esc(e.outcome)}</td></tr>`).join("")}</table>` : "<p>No tool calls yet.</p>";
    }
    box.innerHTML = `<header><strong>Demo agent console</strong><div class="status">${statusLine()}</div></header><nav>${tabs}</nav><div class="body">${body}</div>`;
    box.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; render(); }));
    box.querySelectorAll("[data-task]").forEach((b) => (b.onclick = () => runTask(Number(b.dataset.task))));
    box.querySelectorAll("[data-call]").forEach((b) => (b.onclick = async () => {
      const name = b.dataset.call; let input = {};
      try { input = JSON.parse(box.querySelector(`[data-input="${name}"]`).value || "{}"); } catch { alert("Input must be JSON"); return; }
      try { await T.run(name, input, "demo console"); } catch (e) { /* shown in log */ }
      tab = "log"; render();
    }));
  }

  T.onLog(render);
  S.ready.then(render);
})();
