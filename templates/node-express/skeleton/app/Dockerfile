FROM node:24-bookworm-slim
WORKDIR /app
RUN addgroup --system app && adduser --system --ingroup app app
COPY package.json ./
RUN npm install --omit=dev
COPY src ./src
USER app
EXPOSE 3000
CMD ["node", "--experimental-strip-types", "src/index.ts"]
