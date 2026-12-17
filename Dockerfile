FROM node:24-slim

WORKDIR /app

# Copy backend and token_dev from their project folders
COPY backend/package*.json ./backend/
COPY backend/ ./backend/
COPY token_dev/ ./token_dev/

# Install backend dependencies (including devDependencies for Babel build)
RUN npm --prefix backend install --include=dev

# Compile backend
RUN npm --prefix backend run build

ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000

CMD ["node", "backend/dist/server/server.js"]
