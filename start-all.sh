#!/bin/bash
# KirimPulsa demo bring-up: CKB RPC forwarder + 3 fnn nodes + peers + web app.
# Idempotent-ish: skips processes already listening. Testnet only.
set -u
BASE=/home/hatch/workspace/fiber-agent
export FIBER_SECRET_KEY_PASSWORD="${FIBER_SECRET_KEY_PASSWORD:?set FIBER_SECRET_KEY_PASSWORD}"
up() { curl -s -m 3 -o /dev/null "http://127.0.0.1:$1/"; }
up 18084 || (cd $BASE/prep && nohup node rpc-forwarder.cjs > /tmp/fiber-fwd.log 2>&1 &)
sleep 2
for n in a b c; do
  case $n in a) p=18227;; b) p=18237;; c) p=18247;; esac
  up $p || nohup $BASE/fnn/fnn -c $BASE/prep/nodes/$n/config.yml -d $BASE/prep/nodes/$n > /tmp/fiber-node-$n.log 2>&1 &
done
for i in $(seq 1 30); do
  ok=1; for p in 18227 18237 18247; do up $p || ok=0; done; [ $ok = 1 ] && break; sleep 2
done
$BASE/fnn/fnn-cli -u http://127.0.0.1:18227 --no-banner peer connect_peer --address /ip4/127.0.0.1/tcp/18229/p2p/QmSHZU1u5G4T3uiKn3S9f43Cra2h3spNcrvMyu8mqb3KJt >/dev/null 2>&1
$BASE/fnn/fnn-cli -u http://127.0.0.1:18237 --no-banner peer connect_peer --address /ip4/127.0.0.1/tcp/18230/p2p/QmPEPEDHzRH8ib3xM64PDjTR3GodZw6sUAsMV9LNUxFXXB >/dev/null 2>&1
up 8791 || nohup node $BASE/kirimpuls/server.mjs > /tmp/kirimpuls.log 2>&1 &
sleep 2
curl -s http://127.0.0.1:8791/api/health; echo
echo "KirimPulsa: http://127.0.0.1:8791  (test: node $BASE/kirimpuls/test-e2e.mjs)"
