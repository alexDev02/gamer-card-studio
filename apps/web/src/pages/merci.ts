import { orderStatusResponseSchema } from "@gcs/deck-core";
import { API_ENABLED, h, lang, mount, params, t } from "../ui/common";

const POLL_MS = 3000;
const MAX_POLLS = 40;
const SESSION = /^cs_[A-Za-z0-9_]{1,200}$/;
const sessionId = params.get("session_id") ?? "";
const output = h("div", { role: "status", class: "panel" });
const say = (...nodes: (Node | string)[]): void => output.replaceChildren(...nodes);

async function poll(attempt: number): Promise<void> {
  try {
    const res = await fetch(`/api/order-status?session_id=${encodeURIComponent(sessionId)}`);
    if (!res.ok) throw new Error("status");
    const order = orderStatusResponseSchema.parse(await res.json());
    if (order.status === "ready") return say(h("a", { href: order.download.endpoint }, t.download));
    if (order.status === "refunded") return say(t.refunded);
    if (order.status === "failed") return say(t.orderFailed);
    if (attempt >= MAX_POLLS) return say(t.slow);
    say(t.processing);
    setTimeout(() => void poll(attempt + 1), POLL_MS);
  } catch {
    say(t.failed);
  }
}

const reference = h("input", { id: "session-id", name: "session_id", required: "", pattern: "cs_[A-Za-z0-9_]+", value: sessionId });
const form = h("form", { class: "panel", method: "get" },
  h("label", { class: "field" }, t.reference, reference), h("input", { type: "hidden", name: "lang", value: lang }),
  h("button", { type: "submit" }, t.check));

mount(h("h1", {}, t.findPdf), form, output);
if (!API_ENABLED) say(t.soon);
else if (SESSION.test(sessionId)) void poll(1);
