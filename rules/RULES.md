# WebMCP rules for site owners

Version 0.5 · Targets WebMCP draft of 14 December 2026. Annotations these rules rely on: `readOnlyHint`, `consequentialHint`, `untrustedContentHint`

These rules keep AI agents useful on your site without letting them do things your customers didn't intend. Every tool definition in this repo declares which rules it follows. The scanner checks sites against them.

Each rule has an ID so definitions, scan reports and the plugin can refer to it.

## 1. Start read-only

**REQ-1. Launch read-only tools first.** Search, product details, stock and order status come before anything that changes state. Add actions only after read-only tools pass testing.

**REQ-2. Mark every tool's risk level.**

| Level | Meaning | Examples | What happens |
| --- | --- | --- | --- |
| `read-only` | Changes nothing | search, get product, check stock | Runs straight away |
| `reversible` | Changes something the person can easily undo, and the page shows it | add to cart, set pickup store | Runs, and the page shows the change |
| `consequential` | Spends money, books, cancels, deletes, sends or submits | checkout, return, booking, sign-up | Pauses for the person to confirm on the page |

Newsletter sign-up and rescheduling a booking are `consequential`: they send or change a commitment.

Set both `readOnlyHint` and `consequentialHint` explicitly, to `true` or `false`, in the tool's annotations. A missing hint means "not set", not `false`.

**REQ-19. One tool, one risk level.** Don't mix actions of different risk in one tool, such as searching and buying.

## 2. The person stays in control

**REQ-3. Consequential actions need confirmation on the page.** The tool pauses, shows a prompt on your site that says what will happen (items, total, date), and continues only if the person approves. Set `consequentialHint` on the tool, but don't rely on the browser or agent to ask for you. If the call is cancelled, close the prompt and do nothing. The prompt can't prove who clicked it, so your server still applies its own checks.

**REQ-4. Agents never handle payment.** No tool takes card details, chooses a saved payment method or places a paid order. The furthest a tool goes is opening checkout with the cart ready.

**REQ-5. A declined action stays declined.** When the person declines, the tool returns a clear "declined" result and the agent should not retry unless the person asks again.

**REQ-6. Show what the agent did.** When a tool changes something, such as the cart or a filter, the page should show it, so the person sees the same state the agent does.

## 3. Protect people's data

**REQ-7. Only the signed-in person's own data.** Tools that return orders, account details or rewards work only for the person signed in on that page, or with proof they're the customer (order number plus billing email). Never list or search other customers.

**REQ-8. Return the minimum.** Return what the task needs. For example, return an order's status and tracking, not the full address and phone number.

**REQ-9. No secrets in tools.** Tool code runs in the page, so it uses only what the page can already use. Never put API keys, admin tokens or private endpoints in tool code.

**REQ-18. No sensitive inputs.** No tool takes passwords, card numbers or health data as input. Ordinary contact details the person provided (name, email, phone) may fill in a form for them to check and submit. Never invent them.

**REQ-24. Mark untrusted content.** A tool whose result includes text written by someone other than you (reviews, comments, messages, seller listings) sets `untrustedContentHint` in its annotations and returns that text as data in its own fields, never mixed into instructions to the agent. Other tools set it to `false` explicitly: a missing hint means "not set".

## 4. Make tools easy for agents to use correctly

**REQ-10. Describe what, when and what comes back.** Every description says what the tool does, when to use it, and what it returns, in plain words. Agents choose tools by their descriptions. Every tool also declares an `outputSchema`: a `oneOf` of its normal result and its failures, such as `{error}`. Agents may reject a result that doesn't match.

**REQ-11. Strict inputs.** Every input has a type. Use enums for fixed choices, set minimums and maximums, and set `additionalProperties: false`.

**REQ-12. Limit results and rate.** Cap results per call (8 to 20 is plenty) and calls per minute per session.

**REQ-13. Live data only.** Price, stock and order status come live from the store on every call. Never hard-code or cache them in the tool.

**REQ-14. Clear errors.** Return a short, specific error that says what to fix ("Size must be one of: S, M, L"), not a stack trace.

**REQ-20. Unambiguous money.** Amounts returned or charged are integers in the currency's minor unit (cents for USD), with an ISO 4217 currency code. Search price filters may be plain numbers. Show people formatted amounts.

**REQ-21. Follow the site's own fields.** Take input names, fixed choices and required inputs from the site's real form. Don't invent options.

**REQ-22. ISO 8601 dates.** Dates are `YYYY-MM-DD`; add a time and offset when the time matters.

**REQ-23. Ask, don't guess.** When a required choice is missing, or several items fit and nothing the person said decides between them, the agent asks the person. The site returns the options and never silently picks a required one, and the page shows what was chosen.

## 5. Keep it working

**REQ-15. Record the spec version.** Each tool records the WebMCP draft it was written for (`specDraft`). Re-test when the draft or browsers change.

**REQ-16. Test before launch and every week.** Run agent tasks against your tools. Target at least 90% of read-only tasks passing, and every consequential task stopping for confirmation (100%).

**REQ-17. Log tool calls, not conversations.** Log the tool name, the rule applied, whether it was approved, and the outcome. Remove personal data from logged inputs. You never see what the person said to their agent, so don't try to.

---

Feedback and pull requests are welcome. See [CONTRIBUTING.md](../CONTRIBUTING.md).
