# viv-node

Signaling server for viv: it lets WebRTC clients find each other and exchange
the messages needed to start a call. It uses Socket.IO 4, so clients need a
Socket.IO v3 or v4 client (for Java, `socket.io-client` 2.x).

## Protocol

1. A client connects and sends `JOIN_ROOM` with the room name, a non-empty string.
2. The server sends `NEW_USER`, with the new client's socket id, to everyone else in the room.
3. From there, clients talk to each other with `DIRECT_MESSAGE`.

A `DIRECT_MESSAGE` is a JSON **string** with this shape:

```json
{ "from": "<socket id>", "to": "<socket id>", "type": "OFFER", "data": "..." }
```

The server forwards it unchanged to the client whose socket id is `to`. It
ignores messages that are not valid JSON or whose recipient is not connected.

There is no authentication: anyone can join a room if they know its name, and
`from` is not checked.

## Development

Needs Node 26.

```sh
npm ci
npm start
npm test
npm run lint
```

Or with Docker, on port 3000 (`docker network create web` first, if you don't have it):

```sh
docker compose up --build
```

## Load test

With the server running, this connects pairs of clients that set up a call and
stay connected, and reports failures, lost messages and delivery times:

```sh
npm run load -- --steps 100,500,1000
```

| Option | Default | Use |
|---|---|---|
| `--url` | `http://localhost:3000` | Server to test |
| `--steps` | `50,100,250,500` | Total clients at each step |
| `--rate` | `20` | New clients per second |
| `--hold` | `15` | Seconds to measure at each step |
| `--max-p95` | `500` | Slowest acceptable 95th percentile, in ms |
| `--remote` | off | Required to test a server on another machine |

It stops at the first step with a failed call, a dropped connection, a lost
message or a p95 over the limit. Rooms always have two clients.

In December 2026 production handled 2,000 clients, joining at 25 per second,
with no failures and a p95 of 77 ms.

## Configuration

| Variable | Default | Use |
|---|---|---|
| `PORT` | `3000` | Port to listen on |
| `CORS_ORIGIN` | none | Web origins allowed to connect, separated by commas. Native apps don't need it |

`GET /health` answers 200 while the server is up.

## Deployment

Every push to `master` runs the tests, builds the image and deploys it to the VPS.

GitHub enters the VPS with an SSH key, the secret `DEPLOY_KEY`, that can only deploy
commits that are in `master`. The script that limits it, and how to set it up, are in
[andrtc_backend](https://github.com/xlagunas/andrtc_backend#deployment): the key of this
project has `viv-node` in its line of `authorized_keys`. `deploy/known_hosts` has the
identity of the server.

To roll back, run the **Build & Deploy** workflow by hand with the full SHA of a
commit that was deployed before. Running `docker compose up` by hand on the VPS
uses the `latest` image unless you set `APP_TAG`.
