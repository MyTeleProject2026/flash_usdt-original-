FROM node:24-slim

WORKDIR /app

# Copy only backend and token_dev (avoiding frontend/my_app)
COPY backend/package*.json ./backend/
COPY backend/ ./backend/
COPY token_dev/ ./token_dev/

# Install backend dependencies (including devDependencies for Babel build)
RUN npm --prefix backend install --include=dev

# Compile backend and mock FlashUSDT.js so CJS/ESM syntax errors don't occur
RUN npm --prefix backend run build && \
    node -e "const fs=require('fs'), p='backend/dist/server/utils/FlashUSDT.js'; fs.mkdirSync(require('path').dirname(p), { recursive: true }); fs.writeFileSync(p, 'module.exports=null;module.exports.default=null;');"

ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000

CMD ["node", "backend/dist/server/server.js"]
