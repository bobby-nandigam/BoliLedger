FROM nginx:1.27-alpine

# App shell + reverse-proxy config.
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY public /usr/share/nginx/html

EXPOSE 80

# Use 127.0.0.1 (not localhost) — nginx binds IPv4; localhost may resolve to ::1.
HEALTHCHECK --interval=15s --timeout=3s --retries=5 \
  CMD wget -q --spider http://127.0.0.1/ || exit 1
