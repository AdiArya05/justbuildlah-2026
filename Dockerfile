# Cloud Run-compatible image with Chromium preinstalled for Playwright hit-testing
FROM mcr.microsoft.com/playwright:v1.51.1-noble

WORKDIR /app

# Install dependencies first for better layer caching
COPY package.json package-lock.json ./
RUN npm ci

# Copy application source and static assets (secrets excluded via .dockerignore)
COPY tsconfig.json ./
COPY src ./src
COPY public ./public

# Build TypeScript output and prune devDependencies
RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

CMD ["node", "dist/server.js"]
