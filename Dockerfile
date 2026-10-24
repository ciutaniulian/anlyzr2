FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_APP_MODE=production
ARG VITE_API_URL=""
ENV VITE_APP_MODE=$VITE_APP_MODE
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/templates/default.conf.template
# Limit envsubst to the upstream setting. Nginx's $host, $uri, etc. must survive.
ENV API_UPSTREAM=backend:8080 \
    NGINX_ENVSUBST_FILTER='^API_UPSTREAM$'
EXPOSE 80
