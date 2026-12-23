FROM node:24-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

COPY package.json ./
COPY site ./site

ENV HOST=0.0.0.0
ENV PORT=4173
ENV SHAIYAN_DATA_DIR=/app/data
ENV SHAIYAN_PUBLIC_ACCESS=1

RUN mkdir -p /app/data && chown -R node:node /app

USER node
VOLUME ["/app/data"]
EXPOSE 4173

CMD ["node", "site/server.js"]
