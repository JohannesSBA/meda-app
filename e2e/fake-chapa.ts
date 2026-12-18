import { createServer, type Server } from "node:http";

/**
 * A stand-in for Chapa's API (AGENTS.md §14: vendors are faked, never called from tests). The app
 * reaches it through CHAPA_API_URL. Opening its checkout page counts as paying: it marks the
 * transaction successful and sends the browser to the app's return URL, like Chapa does. Refunds
 * are always accepted and done.
 */
export const FAKE_CHAPA_PORT = Number(process.env.E2E_CHAPA_PORT ?? 3199);
export const FAKE_CHAPA_URL = `http://localhost:${FAKE_CHAPA_PORT}`;

type Transaction = { amount: string; returnUrl: string; paid: boolean };

export function startFakeChapa(): Promise<Server> {
  const transactions = new Map<string, Transaction>();
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", FAKE_CHAPA_URL);
    const json = (status: number, body: unknown) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(body));
    };

    if (request.method === "POST" && url.pathname === "/v1/transaction/initialize") {
      let raw = "";
      request.on("data", (chunk) => (raw += chunk));
      request.on("end", () => {
        const body = JSON.parse(raw) as { tx_ref: string; amount: string; return_url: string };
        transactions.set(body.tx_ref, { amount: body.amount, returnUrl: body.return_url, paid: false });
        json(200, { status: "success", message: "Hosted Link", data: { checkout_url: `${FAKE_CHAPA_URL}/checkout/${body.tx_ref}` } });
      });
      return;
    }
    const checkout = url.pathname.match(/^\/checkout\/(.+)$/);
    const transaction = checkout && transactions.get(checkout[1]);
    if (request.method === "GET" && transaction) {
      transaction.paid = true;
      response.writeHead(302, { location: transaction.returnUrl });
      response.end();
      return;
    }
    const verify = url.pathname.match(/^\/v1\/transaction\/verify\/(.+)$/);
    if (request.method === "GET" && verify) {
      const txRef = decodeURIComponent(verify[1]);
      const found = transactions.get(txRef);
      if (!found) return json(404, { status: "failed", message: "Invalid transaction or Transaction not found", data: null });
      return json(200, {
        status: "success",
        message: "Payment details",
        data: { status: found.paid ? "success" : "pending", tx_ref: txRef, amount: Number(found.amount), currency: "ETB", reference: `AP${txRef.slice(-8)}` },
      });
    }
    // Host payouts (issue #59): two banks, and every subaccount is accepted.
    if (request.method === "GET" && url.pathname === "/v1/banks") {
      return json(200, {
        message: "Banks retrieved",
        data: [
          { id: 128, name: "Commercial Bank of Ethiopia (CBE)", currency: "ETB", acct_length: 13 },
          { id: 855, name: "telebirr", currency: "ETB", is_mobilemoney: 1 },
        ],
      });
    }
    if (request.method === "POST" && url.pathname === "/v1/subaccount") {
      request.resume();
      request.on("end", () => json(200, { status: "success", message: "Subaccount created", data: { subaccount_id: `sub-${Date.now()}` } }));
      return;
    }
    // Refunds (issue #58): every refund is accepted, and reads back as done.
    const refund = url.pathname.match(/^\/v1\/refund\/([^/]+)$/);
    if (request.method === "POST" && refund) {
      request.resume();
      request.on("end", () => json(200, { status: "success", message: "Refund initiated", data: { ref_id: `RF-${refund[1].slice(-8)}` } }));
      return;
    }
    const refundCheck = url.pathname.match(/^\/v1\/refund\/([^/]+)\/verify$/);
    if (request.method === "GET" && refundCheck) {
      return json(200, { status: "success", message: "Refund verified successfully", data: { ref_id: refundCheck[1], status: "refunded" } });
    }
    json(404, { status: "failed", message: "Not found" });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(FAKE_CHAPA_PORT, () => resolve(server));
  });
}
