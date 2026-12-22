# Servidor Socket.IO. Escolta a 0.0.0.0:3000 dins el contenidor
# (PORT a index.js) → Caddy hi arriba per la xarxa "web".
FROM node:26-alpine

WORKDIR /app

# Instal·lació reproduïble des del lockfile, només deps de producció.
COPY package*.json ./
RUN npm ci --omit=dev

COPY index.js server.js ./

ENV NODE_ENV=production
EXPOSE 3000

# Usuari sense privilegis que ja porta la imatge oficial de Node.
USER node

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --start-interval=1s \
    CMD wget -qO /dev/null "http://127.0.0.1:${PORT:-3000}/health" || exit 1

CMD ["node", "index.js"]
