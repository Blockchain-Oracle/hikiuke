FROM node:24-bookworm-slim
WORKDIR /opt/hikiuke
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci --omit=dev
COPY apps/web apps/web
COPY apps/worker apps/worker
COPY packages packages
COPY scripts scripts
RUN npm run build
USER node
EXPOSE 3000
CMD ["npm","start"]
