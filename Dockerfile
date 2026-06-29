# React Customer App Dockerfile
FROM node:18-alpine as build

# Set working directory
WORKDIR /app

# Accept build arguments
ARG VITE_API_BASE_URL=https://api.zoneco.org/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

# Copy package files
COPY package*.json ./

# Install ALL dependencies (including dev dependencies for build)
RUN npm ci

# Copy source code
COPY . .

# Inject build timestamp into service worker for cache busting
ARG BUILD_TIME
RUN if [ -f public/sw.js ]; then sed -i "s/{{BUILD_TIME}}/$(date +%s)/g" public/sw.js; fi

# Build the app
RUN npm run build

# Production stage
FROM nginx:alpine

# Install curl for health check
RUN apk add --no-cache curl

# Copy built app to nginx
COPY --from=build /app/dist /usr/share/nginx/html

# Copy nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose port
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD curl -f http://localhost/health || exit 1

# Start nginx (master runs as root to bind port 80; workers drop to the nginx user)
CMD ["nginx", "-g", "daemon off;"]


