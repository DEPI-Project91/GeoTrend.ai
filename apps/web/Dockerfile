FROM node:20-alpine

WORKDIR /app

COPY package.json ./
RUN npm install

COPY vite.config.ts tsconfig.json index.html ./
COPY src ./src
COPY public ./public

EXPOSE 3000

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
