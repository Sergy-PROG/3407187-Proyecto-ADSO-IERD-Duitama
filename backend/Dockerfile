FROM node:20-alpine

ENV NODE_ENV=production
WORKDIR /app

# Dependencias primero: la capa se reutiliza mientras no cambie package*.json
COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

# No se corre como root dentro del contenedor
USER node

EXPOSE 5000
CMD ["node", "server.cjs"]
