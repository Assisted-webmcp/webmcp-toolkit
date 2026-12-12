import { randomBytes } from "node:crypto";
import { createGuardServer } from "./server.js";

const secret = process.env.GUARD_SECRET || randomBytes(32).toString("hex"); // random per run when not set
const port = Number(process.env.PORT) || 8787;
createGuardServer({ secret, allowOrigin: process.env.ALLOW_ORIGIN }).listen(port, "127.0.0.1", () => {
  console.log(`guard-server on http://127.0.0.1:${port}${process.env.GUARD_SECRET ? "" : " (random secret; tokens reset on restart)"}`);
});
