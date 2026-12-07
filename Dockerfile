FROM node:22-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Ensure writable data & storage directories for SQLite and generated sketches
RUN mkdir -p data storage/generated storage/registry storage/samples && chmod -R 777 data storage

ENV NODE_ENV=production
ENV PORT=7860
EXPOSE 7860

CMD ["npm", "start"]
