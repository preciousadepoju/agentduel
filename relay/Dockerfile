# Matchmaking relay container (Railway / Render / any VPS with Docker)
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
# all config comes from environment variables (see .env.example); the relay holds no keys
CMD ["node", "src/index.js"]
