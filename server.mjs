// KirimPulsa core demo — Fiber hold-invoice remittance corridor (MY/SG -> ID)
// Live: Fiber payment + hold invoice + settle on CKB testnet via local fnn nodes A(sender)->B(hub)->C(agent).
// Mocked (labelled in UI): FX rate feed + IDR cash handover by agent.
import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 8791;
const NODES = { sender: 'http://127.0.0.1:18227', hub: 'http://127.0.0.1:18237', agent: 'http://127.0.0.1:18247' };
const RATE_IDR_PER_RUSD = 16000; // MOCKED FX feed
const FEE_PCT = 0.005;
const DEMO_CKB_PER_RUSD = 0.1; // testnet demo mapping so channel liquidity lasts

async function rpc(url, method, params) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: [params] }),
    signal: AbortSignal.timeout(15000) });
  const j = await r.json();
  if (j.error) throw new Error(method + ': ' + JSON.stringify(j.error));
  return j.result;
}
export function quote(idr) {
  if (!Number.isFinite(idr) || idr < 10000 || idr > 10000000) throw new Error('amount IDR 10.000–10.000.000');
  const fee = Math.round(idr * FEE_PCT);
  const net = idr - fee;
  const rusd = +(net / RATE_IDR_PER_RUSD).toFixed(2);
  const demoCkb = +(rusd * DEMO_CKB_PER_RUSD).toFixed(4);
  return { idr, feeIdr: fee, netIdr: net, rusd, demoCkb, rate: RATE_IDR_PER_RUSD, fxMocked: true };
}
const transfers = new Map();
async function nodesUp() {
  try { const i = await rpc(NODES.agent, 'node_info', {}); return { up: true, agentPubkey: i.pubkey }; }
  catch (e) { return { up: false, error: String(e.message || e) }; }
}
async function send(idr, receiver) {
  const q = quote(idr);
  const id = crypto.randomBytes(4).toString('hex').toUpperCase();
  const preimage = crypto.randomBytes(32);
  const hash = '0x' + crypto.createHash('sha256').update(preimage).digest('hex');
  const t = { id, receiver, quote: q, paymentHash: hash, preimage: '0x' + preimage.toString('hex'),
    status: 'created', mode: 'simulated', createdAt: new Date().toISOString(), events: [] };
  const up = await nodesUp();
  if (up.up) {
    const shannons = '0x' + Math.round(q.demoCkb * 1e8).toString(16);
    const inv = await rpc(NODES.agent, 'new_invoice', { amount: shannons, currency: 'Fibt',
      payment_hash: hash, hash_algorithm: 'sha256', description: `KirimPulsa ${id} to ${receiver}`, expiry: '0xe10', allow_trampoline_routing: true });
    t.invoice = inv.invoice_address; t.mode = 'live-testnet';
    t.events.push('hold invoice created on agent node (payment_hash only, preimage withheld)');
    const pay = await rpc(NODES.sender, 'send_payment', { invoice: t.invoice, amount: shannons, timeout: '0x78' });
    t.events.push('sender payment dispatched: ' + (pay.status || 'inflight'));
    t.status = 'held';
  } else {
    t.invoice = 'fibt-simulated-' + id.toLowerCase();
    t.status = 'held';
    t.events.push('SIMULATED: fnn nodes unreachable (' + up.error + ') — same state machine, no testnet payment');
  }
  transfers.set(id, t);
  return pub(t);
}
async function refresh(t) {
  if (t.mode !== 'live-testnet') return t;
  try {
    const inv = await rpc(NODES.agent, 'get_invoice', { payment_hash: t.paymentHash });
    t.invoiceStatus = inv.status;
    if (inv.status === 'Received' && t.status !== 'settled') t.status = 'held';
    if (inv.status === 'Paid') t.status = 'settled';
    if (inv.status === 'Cancelled' || inv.status === 'Expired') t.status = 'cancelled';
    const pay = await rpc(NODES.sender, 'get_payment', { payment_hash: t.paymentHash });
    t.paymentStatus = pay.status; t.feeShannons = pay.fee;
  } catch (e) { t.refreshError = String(e.message || e); }
  return t;
}
async function agentConfirm(id) {
  const t = transfers.get(id); if (!t) throw new Error('unknown transfer');
  if (t.status !== 'held') throw new Error('transfer not held: ' + t.status);
  if (t.mode === 'live-testnet') {
    await rpc(NODES.agent, 'settle_invoice', { payment_hash: t.paymentHash, payment_preimage: t.preimage });
    t.events.push('agent confirmed IDR cash handover (mocked leg) -> settle_invoice released hold');
  } else t.events.push('SIMULATED settle after agent cash confirmation (mocked leg)');
  t.status = 'settled'; await refresh(t); return pub(t);
}
function pub(t) { const { preimage, ...rest } = t; return rest; }

const server = http.createServer(async (req, res) => {
  const sendJson = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
  try {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/' ) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(fs.readFileSync(path.join(dir, 'public/index.html'))); }
    if (u.pathname === '/api/health') return sendJson(200, { ok: true, nodes: await nodesUp() });
    if (u.pathname === '/api/quote') return sendJson(200, quote(+u.searchParams.get('idr')));
    let body = ''; for await (const c of req) body += c;
    const data = body ? JSON.parse(body) : {};
    if (u.pathname === '/api/send') return sendJson(200, await send(+data.idr, String(data.receiver || 'Family in Indonesia').slice(0, 60)));
    if (u.pathname === '/api/agent-confirm') return sendJson(200, await agentConfirm(data.id));
    if (u.pathname === '/api/status') { const t = transfers.get(u.searchParams.get('id')); if (!t) return sendJson(404, { error: 'unknown' }); await refresh(t); return sendJson(200, pub(t)); }
    sendJson(404, { error: 'not found' });
  } catch (e) { sendJson(400, { error: String(e.message || e) }); }
});
if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(PORT, () => console.log('KirimPulsa on http://127.0.0.1:' + PORT));
export { server };
