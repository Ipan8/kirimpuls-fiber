// E2E: quote -> send (hold) -> agent confirm (settle) against running server + fnn nodes
const B = 'http://127.0.0.1:8791';
const j = async (u, o) => { const r = await fetch(B + u, o); const d = await r.json(); if (!r.ok) throw new Error(u + ' ' + d.error); return d; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (name, cond, extra='') => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name + ' ' + extra); cond ? pass++ : fail++; };

const h = await j('/api/health'); check('health nodes up', h.nodes.up === true);
const q = await j('/api/quote?idr=500000'); check('quote fee 0.5%', q.feeIdr === 2500 && q.netIdr === 497500);
let bad = false; try { await j('/api/quote?idr=100'); } catch { bad = true; } check('quote rejects too small', bad);
const t = await j('/api/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idr: 500000, receiver: 'Ibu Sari - Klaten' }) });
check('send held live-testnet', t.status === 'held' && t.mode === 'live-testnet', t.id + ' ' + t.paymentHash);
await sleep(5000);
const s1 = await j('/api/status?id=' + t.id);
check('invoice Received (escrow held)', s1.invoiceStatus === 'Received', s1.invoiceStatus + '/' + s1.paymentStatus);
const c = await j('/api/agent-confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: t.id }) });
check('agent confirm settled', c.status === 'settled');
await sleep(6000);
const s2 = await j('/api/status?id=' + t.id);
check('invoice Paid', s2.invoiceStatus === 'Paid', s2.invoiceStatus);
check('payment Success', s2.paymentStatus === 'Success', s2.paymentStatus + ' fee=' + s2.feeShannons);
console.log(JSON.stringify({ transfer: s2, pass, fail }, null, 1));
process.exit(fail ? 1 : 0);
