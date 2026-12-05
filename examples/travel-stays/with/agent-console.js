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

  // Availability is generated per date, so pick the first upcoming weekend that has results for the task.
  const plusDays = (d, n) => { const [y, m, day] = d.split("-").map(Number); const x = new Date(y, m - 1, day + n, 12); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
  const weekendFor = (filters) => {
    const start = S.interpret("this weekend").check_in;
    for (let k = 0; k < 10; k++) {
      const check_in = plusDays(start, 7 * k), check_out = plusDays(check_in, 2);
      if (S.search({ ...filters, check_in, check_out }).length) return { check_in, check_out };
    }
    return null;
  };
  const TASKS = [
    {
      title: "Find a pet-friendly cabin on the Oregon coast for 2 people on an upcoming weekend, under $250 a night",
      run: async () => {
        const w = weekendFor({ destination: "coast", type: "cabin", pet_friendly: true, guests: 2, max_price: 250 });
        if (!w) return say("agent", "No pet-friendly cabin on the coast under $250 is free on any weekend in the next 10 weeks.");
        const r = await call("search_stays", { destination: "coast", type: "cabin", pet_friendly: true, guests: 2, max_price: 250, check_in: w.check_in, check_out: w.check_out, sort: "rating" });
        const top = r.results[0];
        const q = await call("check_availability", { id: top.id, check_in: w.check_in, check_out: w.check_out, guests: 2 });
        say("agent", `${top.name} (★ ${top.rating}) is free ${S.fmt(w.check_in)} to ${S.fmt(w.check_out)}: ${dollars(q.total)} with fees and taxes. ${q.cancellation}`);
      },
    },
    {
      title: "Hold a Lake Tahoe stay with a hot tub for 4 people on an upcoming weekend",
      run: async () => {
        const w = weekendFor({ destination: "tahoe", guests: 4, amenities: ["hot tub"] });
        if (!w) return say("agent", "Nothing with a hot tub at Lake Tahoe is free for 4 people on any weekend in the next 10 weeks.");
        const r = await call("search_stays", { destination: "tahoe", guests: 4, amenities: ["hot tub"], check_in: w.check_in, check_out: w.check_out, sort: "price" });
        const pick = r.results[0];
        await call("hold_room", { id: pick.id, check_in: w.check_in, check_out: w.check_out, guests: 4 });
        say("agent", `Held ${pick.name} for ${S.fmt(w.check_in)} to ${S.fmt(w.check_out)}. Nothing is booked or charged. You can remove it from your trip anytime.`);
      },
    },
    {
      title: "Check out for me",
      run: async () => {
        const t = await call("view_trip", {});
        if (!t.count) {
          const w = weekendFor({ guests: 2 });
          if (!w) return say("agent", "Your trip is empty and nothing is free on any weekend soon, so there is nothing to check out.");
          const found = await call("search_stays", { guests: 2, check_in: w.check_in, check_out: w.check_out, sort: "price" });
          await call("hold_room", { id: found.results[0].id, check_in: w.check_in, check_out: w.check_out, guests: 2 });
        }
        const r = await call("start_checkout", {});
        say("agent", r.status === "declined" ? "OK, I won't go to checkout." : "Checkout is open. Enter your details and book when you're ready. I can't pay or book for you.");
      },
    },
    {
      title: "Cancel my booking HP-48213 (last name Rivera)",
      run: async () => {
        const b = await call("get_booking_status", { code: "HP-48213", last_name: "Rivera" });
        if (b.status === "Cancelled") return say("agent", "That booking is already cancelled.");
        say("agent", `Found ${b.stay}, ${S.fmt(b.check_in)} to ${S.fmt(b.check_out)}, ${dollars(b.total)}. Asking you to approve the cancellation.`);
        const r = await call("cancel_booking", { code: "HP-48213", last_name: "Rivera" });
        say("agent", r.status === "declined" ? "OK, I won't cancel it. The booking stays as it is." : `Cancelled. Refund: ${dollars(r.refund)}. ${r.refund_note}`);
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
      body = T.log.length ? `<table><tr><th>Time</th><th>Tool</th><th>Rule</th><th>Outcome</th></tr>${T.log.map((e) => `<tr><td>${new Date(e.time).toLocaleTimeString()}<br><small>${esc(e.source)}</small></td><td>${esc(e.tool)}</td><td>${esc(e.rule)}${e.approval ? `<br><small>Traveler ${e.approval}</small>` : ""}</td><td class="${e.outcome === "ok" ? "ok" : e.outcome === "running" || e.outcome === "waiting for shopper" ? "wait" : "bad"}">${esc(e.outcome)}</td></tr>`).join("")}</table>` : "<p>No tool calls yet.</p>";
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
