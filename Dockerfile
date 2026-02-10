# Build stage
FROM node:20-slim AS builder

WORKDIR /app

# Copy frontend package files for dependency caching
COPY frontend/package*.json ./

# Install frontend dependencies
RUN npm ci --legacy-peer-deps

# Copy source code
COPY frontend/ ./

# Build the application
ENV DATABASE_URL=postgresql://dummy:dummy@localhost:5432/dummy
ENV MODEL_ACCESS_KEY=dummy-key
RUN npm run build

# Production stage
FROM node:20-slim AS production

WORKDIR /app

# Install dumb-init for proper signal handling
RUN apt-get update && apt-get install -y --no-install-recommends dumb-init && rm -rf /var/lib/apt/lists/*

# Copy package files and install production dependencies only
COPY frontend/package*.json ./
RUN npm ci --legacy-peer-deps

# Copy built application from builder stage
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.js ./
COPY --from=builder /app/postcss.config.mjs ./

# Create non-root user for security
RUN groupadd -r appuser && useradd -r -g appuser appuser
RUN chown -R appuser:appuser /app
USER appuser

# App listens on PORT environment variable (default 8080 for App Platform)
ENV PORT=8080
ENV NODE_ENV=production

EXPOSE 8080

# Use dumb-init for proper signal handling and start the application
ENTRYPOINT ["dumb-init", "--"]
CMD ["npm", "start"]