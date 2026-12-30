import { orderStatusResponseSchema } from "@gcs/deck-core";
import { API_ENABLED, h, lang, mount, params, t } from "../ui/common";

const POLL_MS = 3000;
const MAX_POLLS = 20;
const SESSION = /^cs_[A-Za-z0-9_]{1,200}$/;
const sessionId = params.get("session_id") ?? "";
const output = h("div", { role: "status", class: "panel" });
const say = (...nodes: (Node | string)[]): void => output.replaceChildren(...nodes);

const retryButton = (): HTMLElement => {
  const b = h("button", { type: "button" }, t.pack.retry);
  b.addEventListener("click", async () => {
    b.setAttribute("disabled", "");
    say(t.processing);
    try {
      const res = await fetch("/api/retry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId }) });
      if (!res.ok) throw new Error("retry");
      void poll(1);
    } catch { say(t.failed, retryButton()); }
  });
  return b;
};

async function poll(attempt: number): Promise<void> {
  try {
    const res = await fetch(`/api/order-status?session_id=${encodeURIComponent(sessionId)}`);
    if (!res.ok) throw new Error("status");
    const order = orderStatusResponseSchema.parse(await res.json());
    if (order.status === "ready") return say(h("a", { href: order.download.endpoint }, t.download));
    if (order.status === "refunded") return say(t.refunded);
    if (order.status === "failed") {
      const code = [order.errorCode, order.stage, order.failedPage].filter(Boolean).join(" / ") || "?";
      return say(h("p", { class: "error" }, t.pack.error.replace("{c}", code)), retryButton());
    }
    if (attempt >= MAX_POLLS) return say(h("p", {}, t.pack.stuck), retryButton());
    say(order.stage === "waiting_webhook" ? t.pack.waiting : t.processing);
    setTimeout(() => void poll(attempt + 1), POLL_MS);
  } catch {
    say(t.failed, retryButton());
  }
}

const reference = h("input", { id: "session-id", name: "session_id", required: "", pattern: "cs_[A-Za-z0-9_]+", value: sessionId });
const form = h("form", { class: "panel", method: "get" },
  h("label", { class: "field" }, t.reference, reference), h("input", { type: "hidden", name: "lang", value: lang }),
  h("button", { type: "submit" }, t.check));

mount(h("h1", {}, t.findPdf), form, output);
if (!API_ENABLED) say(t.soon);
else if (SESSION.test(sessionId)) void poll(1);
