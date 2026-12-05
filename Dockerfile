# Cloud Run-compatible image with Chromium matching the exact locked Playwright version
FROM node:22-bookworm-slim

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

WORKDIR /app

# Install dependencies and Chromium for the locked Playwright version
COPY package.json package-lock.json ./
RUN npm ci \
  && npx playwright install --with-deps chromium \
  && rm -rf /var/lib/apt/lists/*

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
