const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, startServerProcess, next } = require('./helpers');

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

const invalidMessages = {
    'malformed JSON': 'not json',
    'JSON null': 'null',
    'a JSON string': '"hello"',
    'nothing': undefined,
    'an object without a recipient': '{}',
};

for (const [name, payload] of Object.entries(invalidMessages)) {
    test(`survives a direct message containing ${name}`, async (t) => {
        const server = await startServerProcess(t);
        const alice = await server.connect();
        const bob = await server.connect();
        const message = JSON.stringify({ from: alice.id, to: bob.id, type: 'OFFER' });

        // A client's events are handled in order: Bob only gets the second
        // message if the server survived the first.
        const received = next(bob, 'DIRECT_MESSAGE');
        alice.emit('DIRECT_MESSAGE', payload);
        alice.emit('DIRECT_MESSAGE', message);

        assert.equal(await received, message);
    });
}

test('ignores a request to join a room that is not a non-empty string', async (t) => {
    const server = await startServer(t);
    const alice = await server.connect();

    for (const room of [undefined, null, '', 42, ['a', 'b'], { room: 'a' }]) {
        alice.emit('JOIN_ROOM', room);
    }

    await server.flush(alice);
    assert.deepEqual([...server.io.of('/').sockets.get(alice.id).rooms], [alice.id]);
});

test('does not let a user join the private room of another user', async (t) => {
    const server = await startServer(t);
    const alice = await server.connect();
    const eve = await server.connect();

    eve.emit('JOIN_ROOM', alice.id);

    await server.flush(eve);
    assert.deepEqual([...server.io.of('/').sockets.get(eve.id).rooms], [eve.id]);
});

test('does not send a direct message to a whole room', async (t) => {
    const server = await startServer(t);
    const alice = await server.connect();
    const eve = await server.connect();
    alice.emit('JOIN_ROOM', 'room');
    await server.flush(alice);
    const received = [];
    alice.on('DIRECT_MESSAGE', (message) => received.push(JSON.parse(message).type));

    eve.emit('DIRECT_MESSAGE', JSON.stringify({ from: eve.id, to: 'room', type: 'OFFER' }));
    eve.emit('DIRECT_MESSAGE', JSON.stringify({ from: eve.id, to: alice.id, type: 'ANSWER' }));

    await next(alice, 'DIRECT_MESSAGE');
    assert.deepEqual(received, ['ANSWER']);
});
