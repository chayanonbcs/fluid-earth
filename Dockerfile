# ============================================================================
# Dockerfile for Fluid Earth (Svelte/Vite Application)
# ============================================================================

# ============================================================================
# Stage 1: Build Svelte/Vite Application
# ============================================================================
FROM node:20-alpine AS builder

WORKDIR /app

# Install pnpm (using packageManager from package.json)
RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy package files and patches (needed for pnpm install)
COPY package.json pnpm-lock.yaml ./
COPY patches ./patches

# Install dependencies
RUN pnpm install --frozen-lockfile

# Copy source code
COPY . .

# Build the application
# FEV2R_API can be set to point to external data API (e.g., https://fluid-earth.byrd.osu.edu)
ARG FEV2R_API=""
ENV FEV2R_API=$FEV2R_API
ENV NODE_ENV=production
RUN pnpm build

# ============================================================================
# Stage 2: Production Runtime (Nginx)
# ============================================================================
FROM nginx:alpine AS runner

# Install wget for healthcheck (Coolify requirement)
RUN apk add --no-cache wget

# Copy built files from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Create nginx cache directories
RUN mkdir -p /var/cache/nginx/client_temp \
    /var/cache/nginx/proxy_temp \
    /var/cache/nginx/fastcgi_temp \
    /var/cache/nginx/uwsgi_temp \
    /var/cache/nginx/scgi_temp

# Expose port 80 (configurable via PORT env var for Coolify)
EXPOSE 80

# Use PORT environment variable if provided (Coolify compatibility)
# Note: Nginx listens on port 80 by default, but we can configure it
ENV PORT=80

# Healthcheck for Coolify (using wget as recommended)
# Uses sh to properly expand PORT environment variable
# Uses 127.0.0.1 instead of localhost for better Docker compatibility
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD sh -c 'wget --no-verbose --tries=1 --spider http://127.0.0.1:${PORT:-80}/ || exit 1'

# Start nginx
CMD ["nginx", "-g", "daemon off;"]
