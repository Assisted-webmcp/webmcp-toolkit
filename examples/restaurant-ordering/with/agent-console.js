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
      title: "Find a vegetarian soup and a place to pick it up in Portland",
      run: async () => {
        const r = await call("search_menu", { category: "soups", diet: "vegetarian" });
        const pick = r.results.filter((i) => !i.sold_out).sort((a, b) => a.price - b.price)[0];
        const found = await call("find_locations", { near: "Portland" });
        const place = found.locations.find((l) => l.pickup);
        say("agent", `${pick.name} is ${dollars(pick.price)}. You can pick it up at ${place.name}, ${place.address} (${place.hours}).`);
      },
    },
    {
      title: "Order two bowls of lentil soup for pickup at Riverside, then check out",
      run: async () => {
        await call("set_order_type", { order_type: "pickup", location_id: "riverside" });
        const o = await call("add_to_order", { id: "soup-lentil", size: "bowl", quantity: 2 });
        const r = await call("start_checkout", {});
        say("agent", r.status === "declined" ? "OK, I won't go to checkout." : `Checkout is open with ${o.items} item(s), ${dollars(o.subtotal)}. Place the order yourself when you're ready.`);
      },
    },
    {
      title: "Reorder my last order, CL-20417 (jamie@example.com)",
      run: async () => {
        const ref = { order_number: "CL-20417", email: "jamie@example.com" };
        await call("get_order_status", ref);
        const o = await call("reorder", ref);
        say("agent", `Added ${o.added.join(" and ")}. Your order is now ${dollars(o.subtotal)}. Nothing is placed or charged.`);
      },
    },
    {
      title: "Ask about catering lunch for 30 people",
      run: async () => {
        const r = await call("request_catering", { name: "Jamie Doe", email: "jamie@example.com", guests: 30, message: "Soup and sandwiches for a team lunch for 30." });
        say("agent", r.status === "declined" ? "OK, I won't send it." : "The catering request is sent (demo: nothing leaves your browser).");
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
      body = T.log.length ? `<table><tr><th>Time</th><th>Tool</th><th>Rule</th><th>Outcome</th></tr>${T.log.map((e) => `<tr><td>${new Date(e.time).toLocaleTimeString()}<br><small>${esc(e.source)}</small></td><td>${esc(e.tool)}</td><td>${esc(e.rule)}${e.approval ? `<br><small>Customer ${e.approval}</small>` : ""}</td><td class="${e.outcome === "ok" ? "ok" : e.outcome === "running" || e.outcome === "waiting for shopper" ? "wait" : "bad"}">${esc(e.outcome)}</td></tr>`).join("")}</table>` : "<p>No tool calls yet.</p>";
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
