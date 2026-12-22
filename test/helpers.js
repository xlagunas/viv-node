const { once } = require('node:events');
const { io: connectClient } = require('socket.io-client');
const { createServer } = require('../server');

// Starts a server on a free port and closes it, with its clients, when the test ends.
async function startServer(t, options) {
    const { app, io } = createServer(options);
    const clients = [];
    app.listen(0);
    await once(app, 'listening');
    const url = `http://localhost:${app.address().port}`;

    t.after(async () => {
        clients.forEach((client) => client.disconnect());
        await io.close();
    });

    function client(clientOptions) {
        const socket = connectClient(url, { reconnection: false, forceNew: true, ...clientOptions });
        clients.push(socket);
        return socket;
    }

    async function connect(clientOptions) {
        const socket = client(clientOptions);
        await next(socket, 'connect');
        return socket;
    }

    return { url, io, client, connect };
}

// Resolves with the first argument of the next `event`, or fails after a second.
async function next(socket, event) {
    const [value] = await once(socket, event, { signal: AbortSignal.timeout(1000) });
    return value;
}

// Messages are handled in order, so once a client's message to itself comes
// back, everything it sent earlier has been processed.
async function flush(socket) {
    const received = next(socket, 'DIRECT_MESSAGE');
    socket.emit('DIRECT_MESSAGE', JSON.stringify({ from: socket.id, to: socket.id, type: 'FLUSH' }));
    await received;
}

module.exports = { startServer, next, flush };
