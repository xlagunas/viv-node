const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { startServerProcess, next } = require('./helpers');

for (const signal of ['SIGTERM', 'SIGINT']) {
    test(`disconnects clients and exits cleanly on ${signal}`, async (t) => {
        const server = await startServerProcess(t);
        const alice = await server.connect();
        const disconnected = next(alice, 'disconnect');
        const exited = once(server.child, 'exit', { signal: AbortSignal.timeout(2000) });

        server.child.kill(signal);

        await disconnected;
        assert.deepEqual(await exited, [0, null]);
    });
}
