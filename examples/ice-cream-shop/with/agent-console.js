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

  const who = { name: "Jamie Doe", email: "jamie@example.com" };
  const TASKS = [
    {
      title: "What vegan flavours are there, and where?",
      run: async () => {
        const r = await call("list_flavours", { diet: "vegan" });
        say("agent", r.flavours.map((f) => `${f.name} (${f.shops.join(" and ")})`).join(", ") + ". You buy at the counter; there's no online ordering.");
      },
    },
    {
      title: "Where are the shops and when are they open?",
      run: async () => {
        const r = await call("find_shops", {});
        say("agent", r.shops.map((s) => `${s.name}: ${s.address}, ${s.hours}`).join(". "));
      },
    },
    {
      title: "Ask whether the pistachio contains other nuts",
      run: async () => {
        const r = await call("send_message", { ...who, message: "Does the pistachio ice cream contain other nuts?" });
        say("agent", r.status === "declined" ? "OK, I won't send it." : "Sent (demo: nothing leaves your browser).");
      },
    },
    {
      title: "Ask about a scoop cart for 40 people",
      run: async () => {
        const r = await call("request_catering", { ...who, guests: 40, message: "A scoop cart for a party of 40." });
        say("agent", r.status === "declined" ? "OK, I won't send it." : "Catering request sent (demo).");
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
