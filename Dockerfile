FROM node:24-slim

WORKDIR /app

COPY backend/ ./backend/
COPY token_dev/ ./token_dev/

RUN npm --prefix backend install --include=dev
RUN npm --prefix backend run build

ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000

CMD ["sh", "-c", "cat <<'EOF' > /tmp/abi-guard.cjs\nconst m = require('tronweb');\nconst T = m && (m.TronWeb || m.default || m);\nif (T && T.prototype && typeof T.prototype.contract === 'function' && !T.prototype.contract.__g) {\n  const orig = T.prototype.contract;\n  T.prototype.contract = function(abi, addr) {\n    const clean = Array.isArray(abi) ? abi.filter((x) => x && typeof x === 'object' && typeof x.type === 'string') : abi;\n    return orig.call(this, clean, addr);\n  };\n  T.prototype.contract.__g = true;\n}\nEOF\nexec node -r /tmp/abi-guard.cjs backend/dist/server/server.js"]
