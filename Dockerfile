FROM node:24-slim

WORKDIR /app

COPY backend/ ./backend/
COPY token_dev/ ./token_dev/

RUN npm --prefix backend install --include=dev
RUN npm --prefix backend run build

ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000

CMD ["sh", "-c", "cat <<'EOF' > /tmp/abi-guard.cjs\nconst path = require('path');\nconst Module = require('module');\nconst tronWebPath = path.join('/app/backend/node_modules/tronweb');\nlet TronWebCtor = null;\ntry {\n  const m = require(tronWebPath);\n  TronWebCtor = m && (m.TronWeb || m.default || m);\n  if (TronWebCtor && TronWebCtor.prototype && typeof TronWebCtor.prototype.contract === 'function' && !TronWebCtor.prototype.contract.__g) {\n    const orig = TronWebCtor.prototype.contract;\n    TronWebCtor.prototype.contract = function(abi, addr) {\n      const clean = Array.isArray(abi) ? abi.filter((x) => x && typeof x === 'object' && typeof x.type === 'string') : abi;\n      return orig.call(this, clean, addr);\n    };\n    TronWebCtor.prototype.contract.__g = true;\n  }\n} catch (e) {\n  console.warn('abi-guard skipped:', e.message);\n}\nif (typeof global.findUserByAddress !== 'function') {\n  global.findUserByAddress = async function findUserByAddress(address) {\n    if (!address || typeof address !== 'string') return null;\n    return { address: address.trim(), source: 'onchain-fallback' };\n  };\n}\nconst origLoad = Module._load;\nModule._load = function(request, parent, isMain) {\n  const mod = origLoad.apply(this, arguments);\n  if (request === 'tronweb' && mod && typeof mod !== 'function') {\n    const ctor = mod.TronWeb || (mod.default && (mod.default.TronWeb || mod.default)) || TronWebCtor;\n    if (typeof ctor === 'function') {\n      return new Proxy(mod, {\n        get(target, prop, receiver) {\n          if (prop === 'default') return ctor;\n          return Reflect.get(target, prop, receiver);\n        }\n      });\n    }\n  }\n  return mod;\n};\nEOF\nexec node -r /tmp/abi-guard.cjs backend/dist/server/server.js"]
