FROM node:24-slim AS backend-builder

WORKDIR /app

# Copy only backend and token_dev for the backend service
COPY backend/package*.json ./backend/
COPY backend/ ./backend/
COPY token_dev/ ./token_dev/

# Install backend dependencies (including devDependencies for Babel build)
RUN npm --prefix backend install --include=dev

# Compile backend and write a valid CommonJS object stub for FlashUSDT.js
RUN npm --prefix backend run build && \
    node -e "const fs=require('fs'), p='backend/dist/server/utils/FlashUSDT.js'; fs.mkdirSync(require('path').dirname(p), { recursive: true }); fs.writeFileSync(p, 'module.exports = { default: null };');"

ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000

CMD ["node", "backend/dist/server/server.js"]


FROM ghcr.io/cirruslabs/flutter:stable AS frontend-builder

WORKDIR /app/frontend/my_app
COPY frontend/my_app/pubspec.* ./
RUN flutter pub get

COPY frontend/my_app/ .
RUN flutter build web --release --no-tree-shake-icons


FROM nginx:alpine AS frontend-runner

COPY token_dev/ /usr/share/nginx/html/token_dev/
COPY --from=frontend-builder /app/frontend/my_app/build/web /usr/share/nginx/html/

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
