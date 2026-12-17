FROM node:22-alpine
WORKDIR /app/mcp-server
COPY mcp-server/package.json mcp-server/package-lock.json ./
RUN npm ci --omit=dev
COPY mcp-server/src ./src
ENTRYPOINT ["node", "src/index.mjs"]
