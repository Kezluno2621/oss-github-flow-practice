FROM node:24-alpine AS test
WORKDIR /app
COPY package.json ./
COPY js/ ./js/
COPY server/index.js server/calculate.js server/api.test.js ./server/
RUN node --test js/calculator.test.js server/api.test.js

FROM node:24-alpine
LABEL org.opencontainers.image.source="https://github.com/Kezluno2621/oss-github-flow-practice"
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --from=test /app/package.json ./
COPY --from=test /app/js/calculator.js ./js/
COPY --from=test /app/server/index.js /app/server/calculate.js ./server/
USER node
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/health', {signal:AbortSignal.timeout(2500)}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server/index.js"]
