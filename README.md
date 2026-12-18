# KirimPulsa — send money home over Fiber

A fixed-corridor remittance product for Indonesian migrant workers (TKI) in
Malaysia/Singapore sending money to family in Indonesia. The sender enters an
IDR amount, sees a transparent 0.5% fee and RUSD conversion, and sends over
the Fiber Network. Funds are locked in a **hold-invoice escrow** on the
cash-out agent's node and only settle when the agent confirms the family
received IDR cash — no preimage, no release.

## Live vs mocked (explicit)
- **Live (CKB testnet):** 3 local `fnn` v0.10.1 nodes (sender → hub → agent),
  payment channels `ChannelReady`, multi-hop payment, hold invoice
  (`payment_hash` only, `hash_algorithm: sha256`), `settle_invoice` on agent
  confirmation. Verified 16-18 Dec 2026 (demo video transfer 11E31EDB,
  payment hash
  0x57005a92705e857231789ab5d374bab8a728c1fe4d853027f762f5d30b3a9d39):
  invoice `Received`/`Inflight` while held → `Paid`/`Success` after settle
  (see `evidence/`, 8/8 checks).
- **Mocked:** FX rate feed (fixed 16,000 IDR/RUSD) and the IDR cash handover.
  Demo maps 1 RUSD = 0.1 testnet CKB so channel liquidity lasts; production
  would settle RUSD UDT in the same channels.

## Run the demo
```bash
bash start-all.sh          # forwarder + 3 fnn nodes + peer connect + web app
open http://127.0.0.1:8791
node test-e2e.mjs          # quote -> send(held) -> agent confirm -> Paid/Success
```
Requires the pre-funded testnet node dirs in `../prep/nodes/{a,b,c}` and the
caching CKB RPC forwarder (`../prep/rpc-forwarder.cjs`, port 18084) — raw
testnet RPC through this VM's egress is too slow for fnn client timeouts.
Note: a fresh clone alone does not include those pre-funded node dirs, so
the hosted interface + demo video + `evidence/` logs are the judge-facing
proof; the local run needs the node setup described above.

## How it uses Fiber
Hold invoice as escrow without a custom CKB script: agent creates invoice
with only `payment_hash`; sender's multi-hop payment is held (`Received`);
agent reveals preimage via `settle_invoice` after cash handover, or the TLC
expires/cancels and funds return. Trampoline routing via the hub node means
sender and agent need no direct channel.

## Risks: what if the agent never confirms?
The escrow only protects the sender up to a point. If the cash-out agent
takes the family's cash confirmation hostage — or simply goes offline and
never calls `settle_invoice` — the payment stays held until the TLC expiry,
then the funds return to the sender. The family does not lose money, but
they also do not get paid on time, and a payday remittance that bounces
back days later is a real harm even if nobody steals anything. The opposite
failure matters too: an agent who confirms before actually handing over
cash releases the escrow and the sender has no on-chain recourse. That is
why production needs agent staking, reputation, per-agent limits and a
dispute window before settle — the hold invoice buys time and removes the
"pay first, pray later" problem, it does not remove agent trust entirely.

## Regulation path
Moving other people's money across borders is a licensed activity in both
Indonesia and the sending countries, so KirimPulsa cannot just launch as an
app with a wallet. The realistic route is to partner with a licensed
remittance / money-transfer operator who already holds the permits, KYC/AML
obligations and payout network, and run KirimPulsa as the Fiber settlement
and escrow layer underneath their licence. The partner handles sender
identity checks, transaction monitoring and reporting; KirimPulsa handles
the quote, the hold-invoice escrow and agent confirmation. Until that
partnership exists this stays a testnet product — no real funds, no real
users yet, and that is stated plainly rather than dressed up.

## Limitations
Testnet only; single corridor; agent trust for the mocked cash leg (mitigated
in production by agent staking/reputation); no KYC/AML integration yet.
Team: ipan8 (solo). MIT.

## Hosted interface
https://kirimpuls-fiber.vercel.app/ — hosted UI runs the same state machine simulated in-browser and labelled as such; live Fiber flow is in the demo video + `evidence/`.

## Demo video
https://drive.google.com/file/d/1jXCuib0wOKgQUvlYXQFIW-_tu2ZMnzYk/view?usp=drivesdk
