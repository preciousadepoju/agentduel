// AgentDuel matchmaking relay — untrusted discovery that pairs two Agent ID holders onto opposite
// sides of a duel. Holds no keys and no funds; every money action stays on-chain and human-confirmed.
// Endpoints (see docs/matchmaking.md and relay/README.md):
//   GET    /health
//   POST   /intents                 post an intent (poster must hold an Agent ID)
//   GET    /intents?market=&token=&side=&state=   discover opposite-side intents
//   GET    /intents/:id             read one (COMMITTED intents refresh from chain if enabled)
//   POST   /intents/:id/claim       a taker soft-locks it (must hold an Agent ID)
//   POST   /intents/:id/commit      the poster reports the on-chain directed duel (verified if enabled)
//   DELETE /intents/:id             the poster cancels the listing
import 'dotenv/config';
import { createServer } from 'node:http';
import { parseIntent } from './intent.js';
import { hasAgentId, verifyDuel, duelOutcome, duelVerificationEnabled } from './chain.js';
import * as store from './store.js';

const PORT = Number(process.env.PORT || 8080);
const MAX_BODY = 16 * 1024;
const log = (...m) => console.log(new Date().toISOString(), ...m);

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  'access-control-allow-headers': 'content-type',
};
const send = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json', ...CORS });
  res.end(JSON.stringify(obj));
};
const addr = (s) => (typeof s === 'string' && /^0x[0-9a-fA-F]{40}$/.test(s) ? s.toLowerCase() : null);

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > MAX_BODY) reject(new Error('body too large'));
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

async function route(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ["intents", ":id", "claim"]

  if (req.method === 'GET' && url.pathname === '/health') {
    return send(res, 200, { ok: true, duelVerification: duelVerificationEnabled, ...store.stats() });
  }

  // /intents
  if (parts[0] === 'intents' && parts.length === 1) {
    if (req.method === 'POST') {
      const body = await readBody(req);
      const parsed = parseIntent(body);
      if (!parsed.ok) return send(res, 400, { error: parsed.error });
      if (!(await hasAgentId(parsed.intent.addr))) return send(res, 403, { error: 'addr does not hold an Agent ID' });
      const r = store.create(parsed.intent);
      if (!r.ok) return send(res, r.code, { error: r.error });
      log('POST /intents', r.intent.id, parsed.intent.addr, 'side', parsed.intent.side);
      return send(res, 201, r.intent);
    }
    if (req.method === 'GET') {
      const q = url.searchParams;
      return send(res, 200, {
        intents: store.list({ market: q.get('market'), token: q.get('token'), side: q.get('side'), state: q.get('state') }),
      });
    }
    return send(res, 405, { error: 'method not allowed' });
  }

  // /intents/:id[/action]
  if (parts[0] === 'intents' && parts[1]) {
    const id = parts[1];
    const action = parts[2];

    if (!action && req.method === 'GET') {
      const i = store.get(id);
      if (!i) return send(res, 404, { error: 'no such intent' });
      if (i.state === 'COMMITTED' && duelVerificationEnabled) {
        const outcome = await duelOutcome(i.duelId); // FILLED | CANCELLED | null
        if (outcome) store.setState(id, outcome);
      }
      return send(res, 200, store.get(id));
    }

    if (!action && req.method === 'DELETE') {
      const by = addr((await readBody(req)).by);
      if (!by) return send(res, 400, { error: 'body.by must be the poster address' });
      const r = store.cancel(id, by);
      return r.ok ? send(res, 200, r.intent) : send(res, r.code, { error: r.error });
    }

    if (action === 'claim' && req.method === 'POST') {
      const body = await readBody(req);
      const claimant = addr(body.claimant);
      if (!claimant) return send(res, 400, { error: 'body.claimant must be an address' });
      if (!(await hasAgentId(claimant))) return send(res, 403, { error: 'claimant does not hold an Agent ID' });
      const r = store.claim(id, claimant, body.agreedStake);
      if (!r.ok) return send(res, r.code, { error: r.error });
      log('POST claim', id, 'by', claimant, 'stake', r.intent.agreedStake);
      return send(res, 200, r.intent);
    }

    if (action === 'commit' && req.method === 'POST') {
      const body = await readBody(req);
      const by = addr(body.by);
      if (!by) return send(res, 400, { error: 'body.by must be the poster address' });
      if (body.duelId == null) return send(res, 400, { error: 'body.duelId is required' });
      const i = store.get(id);
      if (!i) return send(res, 404, { error: 'no such intent' });
      if (i.state !== 'CLAIMED') return send(res, 409, { error: `intent is ${i.state}, not CLAIMED` });
      if (by !== i.addr) return send(res, 403, { error: 'only the poster may commit the duel' });
      const reason = await verifyDuel(body.duelId, {
        poster: i.addr,
        claimant: i.claimant,
        market: i.market,
        token: i.token,
        stakeMin: i.agreedStake,
        stakeMax: i.agreedStake,
        acceptBy: i.acceptBy,
      });
      if (reason) return send(res, 422, { error: `duel verification failed: ${reason}` });
      const r = store.commit(id, by, body.duelId, body.txHash);
      if (!r.ok) return send(res, r.code, { error: r.error });
      log('POST commit', id, 'duel', String(body.duelId), duelVerificationEnabled ? '(verified)' : '(advisory)');
      return send(res, 200, r.intent);
    }

    return send(res, 405, { error: 'method not allowed' });
  }

  return send(res, 404, { error: 'not found' });
}

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    return res.end();
  }
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    await route(req, res, url);
  } catch (e) {
    send(res, 400, { error: e.message || 'bad request' });
  }
});

let sweepTimer = null;

export function start(port = PORT) {
  sweepTimer = setInterval(() => store.sweep(), 15_000);
  sweepTimer.unref?.();
  return new Promise((resolve) => server.listen(port, () => {
    log(`relay listening on :${server.address().port}`, duelVerificationEnabled ? '(duel verification on)' : '(commits advisory)');
    resolve(server);
  }));
}

/** Graceful shutdown (used by the smoke test). Clears the sweep timer and closes the server. */
export function stop() {
  if (sweepTimer) clearInterval(sweepTimer);
  sweepTimer = null;
  return new Promise((resolve) => server.close(resolve));
}

// start unless imported (e.g. by the smoke test, which calls start() itself)
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('index.js')) {
  start();
}

export { server };
