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
  confirmation. Verified 16 Dec 2026: invoice `Received`/`Inflight` while
  held → `Paid`/`Success` after settle (see `evidence/e2e-20261216.log`, 8/8).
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

## How it uses Fiber
Hold invoice as escrow without a custom CKB script: agent creates invoice
with only `payment_hash`; sender's multi-hop payment is held (`Received`);
agent reveals preimage via `settle_invoice` after cash handover, or the TLC
expires/cancels and funds return. Trampoline routing via the hub node means
sender and agent need no direct channel.

## Limitations
Testnet only; single corridor; agent trust for the mocked cash leg (mitigated
in production by agent staking/reputation); no KYC/AML integration yet.
Team: ipan8 (solo). MIT.

## Hosted interface
https://kirimpuls-fiber.vercel.app/ — hosted UI runs the same state machine simulated in-browser and labelled as such; live Fiber flow is in the demo video + `evidence/`.
