FROM node:20-alpine
WORKDIR /app
COPY package.json build.mjs ./
COPY src ./src
RUN npm i --no-audit --no-fund && npm run build && npm prune --omit=dev
ENV PORT=8787 FV_DATA=/data
VOLUME ["/data"]
EXPOSE 8787
CMD ["node", "dist/server.mjs"]
