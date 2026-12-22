// Load test: ramps up pairs of clients that set up a call and stay connected.
//
//   npm run load -- --url http://localhost:3000 --steps 100,500,1000
//
// It stops at the first unhealthy step. Hosts other than this machine need --remote.
const { parseArgs } = require('node:util');
const { randomUUID } = require('node:crypto');
const { monitorEventLoopDelay } = require('node:perf_hooks');
const { setTimeout: sleep } = require('node:timers/promises');
const { io } = require('socket.io-client');

const { values: args } = parseArgs({
    options: {
        url: { type: 'string', default: 'http://localhost:3000' },
        steps: { type: 'string', default: '50,100,250,500' }, // total clients at each step
        rate: { type: 'string', default: '20' },              // new clients per second
        hold: { type: 'string', default: '15' },              // seconds to measure at each step
        'max-p95': { type: 'string', default: '500' },        // ms
        remote: { type: 'boolean', default: false },
    },
});

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]', 'host.docker.internal'];
const TIMEOUT = 10_000;
const PING_INTERVAL = 2_000;
const ICE_CANDIDATES = 10;
const SDP = 'x'.repeat(2500);
const CANDIDATE = 'x'.repeat(150);

const pairs = [];
let stats;
let closing = false;

function resetStats() {
    stats = { sent: 0, received: 0, latencies: [], failures: {}, drops: 0 };
}

function fail(reason) {
    stats.failures[reason] = (stats.failures[reason] || 0) + 1;
}

async function connect() {
    const socket = io(args.url, { transports: ['websocket'], reconnection: false, forceNew: true, timeout: TIMEOUT });
    await new Promise((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', (error) => {
            socket.disconnect();
            reject(new Error('connect: ' + error.message));
        });
    });
    socket.on('disconnect', () => {
        if (!closing) stats.drops++;
    });
    return socket;
}

function send(from, to, type, payload) {
    if (!from.connected) return;
    stats.sent++;
    const data = JSON.stringify({ at: performance.now(), payload });
    from.emit('DIRECT_MESSAGE', JSON.stringify({ from: from.id, to, type, data }));
}

function onMessage(socket, handler) {
    socket.on('DIRECT_MESSAGE', (raw) => {
        const message = JSON.parse(raw);
        stats.received++;
        stats.latencies.push(performance.now() - JSON.parse(message.data).at);
        handler(message);
    });
}

// Same exchange as a real call: join, offer, answer, ICE candidates both ways.
async function startPair() {
    const room = 'load-' + randomUUID();
    let caller, callee;
    try {
        caller = await connect();
        caller.emit('JOIN_ROOM', room);
        callee = await connect();
        const [a, b] = [caller, callee];
        const sendCandidates = (from, to) => {
            for (let i = 0; i < ICE_CANDIDATES; i++) send(from, to, 'CANDIDATE', CANDIDATE);
        };
        await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('call setup timed out')), TIMEOUT);
            let candidates = 0;
            const onCandidate = () => {
                if (++candidates === 2 * ICE_CANDIDATES) {
                    clearTimeout(timer);
                    resolve();
                }
            };
            onMessage(a, ({ type }) => {
                if (type === 'ANSWER') sendCandidates(a, b.id);
                if (type === 'CANDIDATE') onCandidate();
            });
            onMessage(b, ({ type, from }) => {
                if (type === 'OFFER') {
                    send(b, from, 'ANSWER', SDP);
                    sendCandidates(b, from);
                }
                if (type === 'CANDIDATE') onCandidate();
            });
            a.once('NEW_USER', (id) => send(a, id, 'OFFER', SDP));
            b.emit('JOIN_ROOM', room);
        });
        pairs.push([a, b]);
    } catch (error) {
        fail(error.message);
        caller?.disconnect();
        callee?.disconnect();
    }
}

function percentile(sorted, p) {
    return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : NaN;
}

async function runStep(target, lag) {
    resetStats();
    lag.reset();
    const missing = Math.round(target / 2) - pairs.length;
    const starting = [];
    for (let i = 0; i < missing; i++) {
        starting.push(startPair());
        await sleep(2000 / Number(args.rate));
        // Don't keep pushing on a server that is already failing.
        if (Object.values(stats.failures).reduce((a, b) => a + b, 0) + stats.drops >= 10) break;
    }
    await Promise.all(starting);

    const timers = pairs.map(([a, b]) => {
        let timer = setTimeout(function ping() {
            send(a, b.id, 'PING', CANDIDATE);
            timer = setTimeout(ping, PING_INTERVAL);
        }, Math.random() * PING_INTERVAL);
        return () => clearTimeout(timer);
    });
    await sleep(Number(args.hold) * 1000);
    timers.forEach((stop) => stop());
    await sleep(2000); // let the last messages arrive

    const sorted = stats.latencies.sort((a, b) => a - b);
    const [p50, p95, p99] = [0.5, 0.95, 0.99].map((p) => Math.round(percentile(sorted, p)));
    const failed = Object.values(stats.failures).reduce((a, b) => a + b, 0);
    const lost = stats.sent - stats.received;
    console.log(`clients=${pairs.length * 2}/${target} failed_calls=${failed} drops=${stats.drops} `
        + `messages=${stats.sent} lost=${lost} p50=${p50}ms p95=${p95}ms p99=${p99}ms `
        + `max=${Math.round(sorted.at(-1))}ms generator_lag_p99=${Math.round(lag.percentile(99) / 1e6)}ms`);
    if (failed) console.log('  failures:', stats.failures);

    return failed === 0 && stats.drops === 0 && lost === 0 && p95 <= Number(args['max-p95']);
}

async function main() {
    const { hostname } = new URL(args.url);
    if (!LOCAL_HOSTS.includes(hostname) && !args.remote) {
        throw new Error(`${hostname} is not local: pass --remote to load it anyway`);
    }
    process.once('SIGINT', () => process.exit(130));
    resetStats();
    const lag = monitorEventLoopDelay();
    lag.enable();
    console.log(`Target ${args.url}`);
    let healthy = 0;
    for (const target of args.steps.split(',').map(Number)) {
        if (!await runStep(target, lag)) {
            console.log(`Stopped: unhealthy at ${target} clients`);
            process.exitCode = 1;
            break;
        }
        healthy = target;
    }
    console.log(`Highest healthy step: ${healthy} clients`);
    closing = true;
    pairs.flat().forEach((socket) => socket.disconnect());
    await sleep(500);
    process.exit();
}

main().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
