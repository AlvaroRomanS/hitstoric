// Connections between the host and players, relayed through free public MQTT servers.
//
// Why a relay: direct browser-to-browser (WebRTC) links often fail between a phone and a laptop,
// and the free relay servers PeerJS relied on have shut down. MQTT over secure WebSockets works on
// any Wi-Fi or mobile network. The host listens on every server below at once; a player uses the
// first one that answers, so the game keeps working if one server is down.
//
// Topics (CODE = room code):
//   needledrop/v1/CODE/host        retained "host is here" marker, cleared when the host leaves
//   needledrop/v1/CODE/to-host     player -> host   { from, msg }
//   needledrop/v1/CODE/to/<id>     host -> one player

/* global mqtt */

export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

const PREFIX = 'needledrop/v1/';
const topics = (code) => {
  const base = PREFIX + code.toUpperCase();
  return { host: `${base}/host`, toHost: `${base}/to-host`, to: (id) => `${base}/to/${id}` };
};

const encode = (value) => JSON.stringify(value);
function decode(payload) {
  const text = payload.toString();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function randomId() {
  return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
}

// Tiny event emitter with the same shape PeerJS connections had: on('data' | 'close' | 'error').
class Connection {
  constructor(sendFn, closeFn) {
    this.open = true;
    this._send = sendFn;
    this._closeFn = closeFn;
    this._handlers = {};
  }
  on(event, handler) {
    (this._handlers[event] ||= []).push(handler);
  }
  _emit(event, value) {
    (this._handlers[event] || []).forEach((h) => h(value));
  }
  send(msg) {
    if (this.open) this._send(msg);
  }
  close() {
    if (!this.open) return;
    this.open = false;
    this._closeFn?.();
    this._emit('close');
  }
}

// Connects to one broker, resolving once connected (or rejecting after a timeout).
function connectBroker(url, options) {
  return new Promise((resolve, reject) => {
    const client = mqtt.connect(url, { connectTimeout: 6000, keepalive: 20, clean: true, ...options });
    const fail = (err) => {
      client.end(true);
      reject(err || new Error(`Could not reach ${url}`));
    };
    const timer = setTimeout(() => fail(), 7000);
    client.once('connect', () => {
      clearTimeout(timer);
      resolve(client);
    });
    client.once('error', (err) => {
      clearTimeout(timer);
      fail(err);
    });
  });
}

function waitForRetained(client, topic, ms) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      client.removeListener('message', onMessage);
      client.unsubscribe(topic);
      resolve(value);
    };
    const onMessage = (t, payload) => t === topic && finish(decode(payload));
    client.on('message', onMessage);
    client.subscribe(topic, { qos: 1 });
    setTimeout(() => finish(null), ms);
  });
}

// ---------- Host ----------

// Opens a room. `makeCode` returns a fresh random room code; codes already in use are skipped.
// Calls onConnection(conn) for each new player connection.
export async function openHostRoom(makeCode, onConnection) {
  const hostId = randomId();
  const results = await Promise.allSettled(
    BROKERS.map((url) => connectBroker(url, { clientId: `nd-probe-${hostId}-${BROKERS.indexOf(url)}`, reconnectPeriod: 0 }))
  );
  const probes = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (!probes.length) throw Object.assign(new Error('Could not reach the connection servers.'), { code: 'unreachable' });

  // Pick a code that no other open room is using.
  let code = null;
  for (let attempt = 0; attempt < 5 && !code; attempt++) {
    const candidate = makeCode();
    const found = await waitForRetained(probes[0], topics(candidate).host, 1200);
    if (!found) code = candidate;
  }
  probes.forEach((c) => c.end(true));
  if (!code) throw Object.assign(new Error('Could not find a free room code.'), { code: 'noFreeCode' });

  const t = topics(code);
  const conns = new Map(); // player client id -> Connection
  const clients = [];

  for (const url of BROKERS) {
    const client = mqtt.connect(url, {
      clientId: `nd-host-${hostId}-${BROKERS.indexOf(url)}`,
      keepalive: 20,
      reconnectPeriod: 2000,
      connectTimeout: 6000,
      clean: true,
      // If the host vanishes (tab closed, laptop asleep), the broker clears the "host is here" marker.
      will: { topic: t.host, payload: '', qos: 1, retain: true },
    });
    client.on('connect', () => {
      client.subscribe(t.toHost, { qos: 1 });
      client.publish(t.host, encode({ hostId, ts: Date.now() }), { qos: 1, retain: true });
    });
    client.on('error', (err) => console.warn('Relay error', url, err?.message));
    client.on('message', (topic, payload) => {
      if (topic !== t.toHost) return;
      const envelope = decode(payload);
      if (!envelope || typeof envelope.from !== 'string') return;
      const { from, msg } = envelope;

      if (msg?.t === 'bye') {
        conns.get(from)?.close();
        conns.delete(from);
        return;
      }
      let conn = conns.get(from);
      if (!conn || !conn.open) {
        if (msg?.t !== 'join') return; // only a join message opens a connection
        conn = new Connection(
          (out) => client.publish(t.to(from), encode(out), { qos: 1 }),
          () => client.publish(t.to(from), encode({ t: 'closed' }), { qos: 1 })
        );
        conns.set(from, conn);
        onConnection(conn);
      }
      conn._emit('data', msg);
    });
    clients.push(client);
  }

  const close = () => {
    for (const client of clients) {
      if (client.connected) client.publish(t.host, '', { qos: 1, retain: true });
      client.end(false);
    }
  };
  window.addEventListener('pagehide', close);

  return { code, close };
}

// ---------- Player ----------

// Connects to a room. Resolves with a Connection, or rejects with { notFound: true }
// if no host is answering for that code on any server.
export async function connectToRoom(code) {
  const t = topics(code);
  const myId = randomId();
  let reachedAny = false;

  for (const url of BROKERS) {
    let client;
    try {
      client = await connectBroker(url, {
        clientId: `nd-player-${myId}`,
        reconnectPeriod: 0, // the player screen handles retries itself
        // If the phone drops off without saying goodbye, tell the host.
        will: { topic: t.toHost, payload: encode({ from: myId, msg: { t: 'bye' } }), qos: 1, retain: false },
      });
    } catch {
      continue;
    }
    reachedAny = true;

    const presence = await waitForRetained(client, t.host, 2500);
    if (!presence) {
      client.end(true);
      continue;
    }

    const conn = new Connection(
      (msg) => client.publish(t.toHost, encode({ from: myId, msg }), { qos: 1 }),
      () => {
        client.publish(t.toHost, encode({ from: myId, msg: { t: 'bye' } }), { qos: 1 }, () => client.end(false));
      }
    );
    client.on('message', (topic, payload) => {
      const msg = decode(payload);
      if (topic === t.to(myId)) {
        if (msg?.t === 'closed') return conn.close();
        if (msg) conn._emit('data', msg);
      } else if (topic === t.host && !msg) {
        // The host's marker was cleared: the room closed.
        conn.open = false;
        client.end(true);
        conn._emit('close');
      }
    });
    const lost = () => {
      if (!conn.open) return;
      conn.open = false;
      conn._emit('close');
    };
    client.on('close', lost);
    client.on('offline', lost);

    await new Promise((resolve) => client.subscribe([t.to(myId), t.host], { qos: 1 }, resolve));
    return conn;
  }

  if (!reachedAny) throw new Error('Could not reach the connection servers.');
  throw { notFound: true };
}

// Requests the screen to stay awake (supported on most modern phones and browsers).
export async function keepScreenAwake() {
  if (!('wakeLock' in navigator)) return;
  const request = async () => {
    try {
      await navigator.wakeLock.request('screen');
    } catch {
      /* not allowed right now: ignore */
    }
  };
  await request();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') request();
  });
}
