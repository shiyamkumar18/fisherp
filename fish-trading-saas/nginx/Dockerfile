# =============================================================================
# FisherP – build the React app and serve it with Nginx
# =============================================================================

FROM node:22.15.0-alpine AS frontend-builder

WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

FROM nginx:1.28.0-alpine

RUN rm /etc/nginx/conf.d/default.conf

COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/ssl.conf /etc/nginx/conf.d/ssl.conf
COPY nginx/proxy_params.conf /etc/nginx/conf.d/proxy_params.conf
COPY nginx/app-routes.conf /etc/nginx/app-routes.conf
COPY --from=frontend-builder /app/dist /usr/share/nginx/html

RUN mkdir -p /etc/nginx/ssl \
             /var/www/static \
    && chown -R nginx:nginx /etc/nginx/ssl /var/www /usr/share/nginx/html \
                            /var/cache/nginx /var/log/nginx /tmp

USER nginx

EXPOSE 8080 8443

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://localhost:8080/_nginx-health || exit 1

CMD ["nginx", "-g", "daemon off;"]
