FROM node:22-alpine

WORKDIR /app

# Install dependencies needed for dev tools if any
RUN apk add --no-cache bash git

COPY package*.json ./

RUN npm install

COPY . .

# Expose Metro Bundler port
EXPOSE 8081

ENV CI=true

CMD ["npx", "expo", "start", "--host", "lan"]
