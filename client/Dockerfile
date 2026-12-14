# This file has three stages. compose.yaml picks one with "target":
#   dev         - Vite's development server (what we use day to day)
#   build       - turns the Vue app into plain HTML, CSS and JavaScript files
#   production  - Caddy serving those files, with HTTPS (compose.prod.yaml)

# ---- dev ----
# Start from an image that already has Node installed.
FROM node:26-slim AS dev

# Work inside this folder in the image.
WORKDIR /app

# Copy only the package files, then install the exact versions they list.
COPY package.json package-lock.json ./
RUN npm ci

# Copy the rest of our code.
COPY . .

# Check the types while building, so an image with a type error is never made.
RUN npm run typecheck

# Document which port Vite listens on.
EXPOSE 5173

# The command that runs when a container starts.
# --host lets Vite accept connections from outside its container.
CMD ["npm", "run", "dev", "--", "--host"]

# ---- build ----
# Starts from the dev stage, so the packages are installed and the types are checked.
FROM dev AS build

# Writes the finished site into /app/dist.
RUN npx vite build

# ---- production ----
# A fresh, small image with only Caddy in it. No Node, no source code:
# just the finished files copied out of the build stage.
FROM caddy:2 AS production

COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
