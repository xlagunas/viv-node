# Socket.IO server. Listens on 0.0.0.0:3000 inside the container
# (PORT in index.js); Caddy reaches it through the "web" network.
FROM node:26-alpine

WORKDIR /app

# Reproducible install from the lockfile, production dependencies only.
COPY package*.json ./
RUN npm ci --omit=dev

COPY index.js server.js ./

ENV NODE_ENV=production
EXPOSE 3000

# Unprivileged user that ships with the official Node image.
USER node

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --start-interval=1s \
    CMD wget -qO /dev/null "http://127.0.0.1:${PORT:-3000}/health" || exit 1

CMD ["node", "index.js"]
