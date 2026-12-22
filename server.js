const http = require('http');
const { Server } = require('socket.io');

// corsOrigins: origins of the web pages allowed to connect. Native apps don't need it.
function createServer({ corsOrigins = [] } = {}) {
    const app = http.createServer(onRequest);
    const io = new Server(app, { cors: { origin: corsOrigins } });

    io.on('connect', onConnect);

    return { app, io };
}

// Socket.IO answers its own requests; everything else ends up here.
function onRequest(request, response) {
    response.writeHead(request.url === '/health' ? 200 : 404).end();
}

function onConnect(socket) {
    logMessage(socket, 'New user connected');
    onJoinRoom(socket);
    handleDirectMessage(socket);
    onDisconnect(socket)
}

function onJoinRoom(socket) {
    socket.on('JOIN_ROOM', (data) => {
        // Every socket has a private room named after its id: joining someone
        // else's would mean receiving their direct messages.
        if (typeof data !== 'string' || data === '' || isConnected(socket, data)) {
            logMessage(socket, 'Ignored request to join an invalid room');
            return;
        }
        socket.join(data);
        logMessage(socket, 'Joined room [' + data + ']');
        socket.to(data).emit('NEW_USER', socket.id);
    })
}

//data message should contain: from, to, content
function handleDirectMessage(socket) {
    socket.on('DIRECT_MESSAGE', (data) => {
        const jsonData = parseMessage(data);
        if (!jsonData || !isConnected(socket, jsonData.to)) {
            logMessage(socket, 'Ignored invalid direct message');
            return;
        }
        logMessage(socket, 'Direct message sent to [' + jsonData.to + '] of type: ['+jsonData.type+']');
        socket.to(jsonData.to).emit('DIRECT_MESSAGE', data)
    });
}

function parseMessage(data) {
    try {
        return JSON.parse(data);
    } catch {
        return null;
    }
}

function isConnected(socket, id) {
    return socket.nsp.sockets.has(id);
}

function onDisconnect(socket) {
    socket.on('disconnect', () => {
        logMessage(socket, 'Disconnected')
    })
}

function logMessage(socket, message) {
    console.log('[' + socket.id + '] ' + message)
}

module.exports = { createServer };
