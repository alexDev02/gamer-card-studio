import { avatarPreview } from "./avatar";
import { ApiError, json, type Env } from "./http";
import { checkout, downloadPdf, orderStatus, resendLink, webhook } from "./routes";

const ROUTES: Record<string, (req: Request, env: Env) => Promise<Response>> = {
  "POST /api/avatar-preview": avatarPreview,
  "POST /api/checkout": checkout,
  "POST /api/webhooks/stripe": webhook,
  "GET /api/order-status": orderStatus,
  "GET /api/download": downloadPdf,
  "POST /api/resend-link": resendLink,
};

export const worker = {
  async fetch(req: Request, env: Env): Promise<Response> {
    const requestId = `req_${crypto.randomUUID()}`;
    try {
      const route = ROUTES[`${req.method} ${new URL(req.url).pathname}`];
      if (!route) throw new ApiError(404, "NOT_FOUND", "Route inconnue");
      return await route(req, env);
    } catch (error) {
      if (error instanceof ApiError) {
        return json({ error: { code: error.code, message: error.message, fields: error.fields, requestId } }, error.status);
      }
      console.error(requestId, error instanceof Error ? error.stack ?? error.message : error);
      return json({ error: { code: "INTERNAL", message: "Erreur interne", fields: [], requestId } }, 500);
    }
  },
};
// Format « module worker » imposé par Cloudflare : seule exception aux exports nommés.
export default worker;
