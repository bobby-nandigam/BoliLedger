FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

# Install production deps first for better layer caching.
COPY package.json ./
RUN npm install --omit=dev && npm cache clean --force

COPY . .

# Run as the built-in non-root user.
USER node

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=3s --start-period=25s --retries=5 \
  CMD wget -q --spider http://localhost:3000/api/ready || exit 1

CMD ["node", "src/server.js"]
