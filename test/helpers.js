const { once } = require('node:events');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { io: connectClient } = require('socket.io-client');
const { createServer } = require('../server');

// Starts a server on a free port and closes it, with its clients, when the test ends.
async function startServer(t, options) {
    const { app, io } = createServer(options);
    app.listen(0);
    await once(app, 'listening');
    const url = `http://localhost:${app.address().port}`;
    const clients = createClients(t, url);
    t.after(() => io.close());

    // Events are handled in order, so once the server sees this one it has
    // processed everything the client sent earlier.
    async function flush(socket) {
        const seen = next(io.of('/').sockets.get(socket.id), 'FLUSH');
        socket.emit('FLUSH');
        await seen;
    }

    return { url, io, flush, ...clients };
}

// Same, but in its own process: the test runner swallows uncaught exceptions,
// so a crash can only be seen from outside.
async function startServerProcess(t) {
    const script = `
        const { app } = require('./server').createServer();
        app.listen(0, () => process.send(app.address().port));
    `;
    const child = spawn(process.execPath, ['-e', script], {
        cwd: path.join(__dirname, '..'),
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    t.after(() => child.kill('SIGKILL'));
    const port = await next(child, 'message');
    const url = `http://localhost:${port}`;

    return { url, child, ...createClients(t, url) };
}

function createClients(t, url) {
    const clients = [];
    t.after(() => clients.forEach((client) => client.disconnect()));

    function client(options) {
        const socket = connectClient(url, { reconnection: false, forceNew: true, ...options });
        clients.push(socket);
        return socket;
    }

    async function connect(options) {
        const socket = client(options);
        await next(socket, 'connect');
        return socket;
    }

    return { client, connect };
}

// Resolves with the first argument of the next `event`, or fails after two seconds.
async function next(emitter, event) {
    const [value] = await once(emitter, event, { signal: AbortSignal.timeout(2000) });
    return value;
}

module.exports = { startServer, startServerProcess, next };
