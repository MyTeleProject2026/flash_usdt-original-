FROM node:24-slim

WORKDIR /app

COPY backend/ ./backend/
COPY token_dev/ ./token_dev/

RUN npm --prefix backend install --include=dev
RUN npm --prefix backend run build

ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000

CMD ["sh", "-c", "cat <<'EOF' > /tmp/abi-guard.cjs\nconst path = require('path');\nconst Module = require('module');\nconst tronWebPath = path.join('/app/backend/node_modules/tronweb');\ntry {\n  const m = require(tronWebPath);\n  const T = m && (m.TronWeb || m.default || m);\n  if (T && T.prototype && typeof T.prototype.contract === 'function' && !T.prototype.contract.__g) {\n    const orig = T.prototype.contract;\n    T.prototype.contract = function(abi, addr) {\n      const clean = Array.isArray(abi) ? abi.filter((x) => x && typeof x === 'object' && typeof x.type === 'string') : abi;\n      return orig.call(this, clean, addr);\n    };\n    T.prototype.contract.__g = true;\n  }\n} catch (e) {\n  console.warn('abi-guard skipped:', e.message);\n}\nconst origLoad = Module._load;\nModule._load = function(request, parent, isMain) {\n  if (request === 'tronweb') return require(tronWebPath);\n  return origLoad.apply(this, arguments);\n};\nEOF\nexec node -r /tmp/abi-guard.cjs backend/dist/server/server.js"]
