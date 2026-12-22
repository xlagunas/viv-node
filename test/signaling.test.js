const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, next } = require('./helpers');

test('tells the room when a user joins', async (t) => {
    const server = await startServer(t);
    const alice = await server.connect();
    const bob = await server.connect();
    const joined = next(server.io.of('/').adapter, 'join-room');
    alice.emit('JOIN_ROOM', 'room');
    assert.equal(await joined, 'room');

    const newUser = next(alice, 'NEW_USER');
    bob.emit('JOIN_ROOM', 'room');

    assert.equal(await newUser, bob.id);
});

test('forwards a direct message unchanged to its recipient', async (t) => {
    const server = await startServer(t);
    const alice = await server.connect();
    const bob = await server.connect();
    const message = JSON.stringify({ from: alice.id, to: bob.id, type: 'OFFER', data: 'sdp' });

    const received = next(bob, 'DIRECT_MESSAGE');
    alice.emit('DIRECT_MESSAGE', message);

    assert.equal(await received, message);
});
