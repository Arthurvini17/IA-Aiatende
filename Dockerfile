# Build Stage
FROM node:18-slim AS builder

WORKDIR /app

COPY package*.json ./
COPY tsconfig.json ./
COPY prisma ./prisma/

RUN apt-get update -y && apt-get install -y openssl

RUN npm install
RUN npx prisma generate

COPY src ./src

RUN npm run build

# Production Stage
FROM node:18-slim

RUN apt-get update -y && apt-get install -y openssl


WORKDIR /app

COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma

# Install only production dependencies if needed, but we copied node_modules already.
# If we wanted to be leaner, we would run npm ci --only=production here instead of copying node_modules.
# For simplicity and speed in this context, copying is fine.

EXPOSE 3000

CMD ["node", "dist/server.js"]
