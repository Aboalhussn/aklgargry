# Builds the web client, then serves it + the realtime game server from one container.
FROM node:22-slim AS web
WORKDIR /app
COPY data ./data
COPY client/package*.json ./client/
RUN cd client && npm ci --no-audit --no-fund
COPY client ./client
RUN cd client && npm run build

FROM python:3.12-slim
WORKDIR /app
COPY server/requirements.txt ./server/
RUN pip install --no-cache-dir -r server/requirements.txt
COPY data ./data
COPY server ./server
COPY --from=web /app/client/dist ./client/dist
ENV PORT=10000 KK_DB=/tmp/rooms.db
WORKDIR /app/server
CMD gunicorn -w 1 --threads 100 -b 0.0.0.0:$PORT app:app
