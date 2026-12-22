const test = require('node:test');
const assert = require('node:assert/strict');
const { startServerProcess } = require('./helpers');

async function allowedOrigin(server, origin) {
    const response = await fetch(`${server.url}/socket.io/?EIO=4&transport=polling`, {
        headers: { Origin: origin },
        signal: AbortSignal.timeout(1000),
    });
    return response.headers.get('access-control-allow-origin');
}

test('allows browsers from every origin listed in CORS_ORIGIN', async (t) => {
    const server = await startServerProcess(t, { CORS_ORIGIN: 'https://a.test, https://b.test' });

    assert.equal(await allowedOrigin(server, 'https://a.test'), 'https://a.test');
    assert.equal(await allowedOrigin(server, 'https://b.test'), 'https://b.test');
    assert.equal(await allowedOrigin(server, 'https://evil.test'), null);
});

test('allows no other origin by default', async (t) => {
    const server = await startServerProcess(t, { CORS_ORIGIN: '' });

    assert.equal(await allowedOrigin(server, 'https://a.test'), null);
});
