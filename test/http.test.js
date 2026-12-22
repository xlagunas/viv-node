const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, startServerProcess } = require('./helpers');

test('answers health checks', async (t) => {
    const server = await startServer(t);

    const response = await fetch(`${server.url}/health`, { signal: AbortSignal.timeout(1000) });

    assert.equal(response.status, 200);
});

test('answers 404 to unknown paths', async (t) => {
    const server = await startServer(t);

    const response = await fetch(`${server.url}/unknown`, { signal: AbortSignal.timeout(1000) });

    assert.equal(response.status, 404);
});

test('listens on the port given in PORT', async (t) => {
    const server = await startServerProcess(t, { PORT: '4567' });

    assert.equal(server.port, 4567);
});
