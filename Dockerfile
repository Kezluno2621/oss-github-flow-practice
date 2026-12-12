FROM node:24-alpine
LABEL org.opencontainers.image.source="https://github.com/Kezluno2621/oss-github-flow-practice"
WORKDIR /app
COPY js/calculator.js ./js/calculator.js
USER node
CMD ["node", "-e", "const { add, subtract, divide } = require('./js/calculator'); console.log(JSON.stringify({ add: add(8, 2), subtract: subtract(8, 2), divide: divide(8, 2) }));"]
