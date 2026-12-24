FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run lint && npm run build

FROM nginx:1.27-alpine
# Official image renders /etc/nginx/templates/*.template with the container's environment (envsubst).
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY nginx/40-cert-reload.sh /docker-entrypoint.d/40-cert-reload.sh
RUN chmod +x /docker-entrypoint.d/40-cert-reload.sh
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80 443
