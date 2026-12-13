# Start from an image that already has Node installed.
FROM node:26-slim

# Work inside this folder in the image.
WORKDIR /app

# Copy only the package files, then install the exact versions they list.
# (For now this includes development tools like Vitest so we can run tests.)
COPY package.json package-lock.json ./
RUN npm ci

# Copy the rest of our code.
COPY --chown=node:node . .

# A folder for uploaded photos, owned by the "node" user so the server can write to it.
# The volume in compose.yaml is mounted here, and starts with this folder's owner.
RUN mkdir -p uploads && chown node:node uploads

# Run as a regular user instead of root (administrator).
USER node

# Document which port the server listens on.
EXPOSE 3000

# The command that runs when a container starts.
CMD ["node", "src/index.ts"]
