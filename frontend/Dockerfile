# Stage 1: Verify frontend tests and static assets
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json ./
COPY public ./public
COPY tests ./tests
RUN npm test && npm run build

# Stage 2: Serve static web frontend with Nginx
FROM nginx:alpine AS runtime
ENV BACKEND_HOST=backend \
    BACKEND_PORT=4000

RUN apk upgrade --no-cache

COPY default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/public /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/nginx-health || exit 1

CMD ["nginx", "-g", "daemon off;"]
