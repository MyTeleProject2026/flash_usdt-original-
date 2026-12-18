FROM node:24-slim

WORKDIR /app

COPY backend/ ./backend/
COPY token_dev/ ./token_dev/

RUN npm --prefix backend install --include=dev
RUN npm --prefix backend run build

ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000

CMD ["sh", "-c", "node -e 'const fs=require(\"fs\");const p=\"backend/dist/server/utils/FlashUSDT.js\";if(fs.existsSync(p)){let c=fs.readFileSync(p,\"utf8\");if(!c.includes(\"__patchTronWebContract\")){const hook=\"function __patchTronWebContract(tw){if(tw&&typeof tw.contract===\"function\"&&!tw.contract.__patched){const orig=tw.contract.bind(tw);tw.contract=function(abi,addr){const clean=Array.isArray(abi)?abi.filter((x)=>x&&typeof x===\"object\"&&typeof x.type===\"string\"):abi;return orig(clean,addr);};tw.contract.__patched=true;}return tw;}\\n\";c=c.replace(/new TronWeb\\(/g,\"__patchTronWebContract(new TronWeb(\");c=c.replace(/\\)\\s*;/g,(m)=>m.includes(\"__patchTronWebContract\")?m:m);c=c.replace(/(new TronWeb\\([^;]*\\))/g,\"__patchTronWebContract($1)\");c=hook+c;fs.writeFileSync(p,c,\"utf8\");}}' && exec node backend/dist/server/server.js"]
