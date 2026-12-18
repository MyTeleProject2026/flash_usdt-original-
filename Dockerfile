FROM node:24-slim

WORKDIR /app

COPY backend/ ./backend/
COPY token_dev/ ./token_dev/

RUN npm --prefix backend install --include=dev
RUN npm --prefix backend run build

ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000

CMD ["sh", "-c", "node -e 'const fs=require(\"fs\");const p=\"backend/dist/server/utils/FlashUSDT.js\";if(fs.existsSync(p)){let c=fs.readFileSync(p,\"utf8\");if(!c.includes(\"__sanitizedAbi\")){c=c.replace(/artifact\\.abi/g,\"__sanitizedAbi(artifact.abi)\")+\"\\nfunction __sanitizedAbi(a){if(typeof a===\\\"string\\\"){try{a=JSON.parse(a);}catch{return [];}}return Array.isArray(a)?a.filter((x)=>x&&typeof x===\\\"object\\\"&&typeof x.type===\\\"string\\\"):[];}\\n\";fs.writeFileSync(p,c,\"utf8\");}}' && exec node backend/dist/server/server.js"]
