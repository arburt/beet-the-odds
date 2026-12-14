# Start from an image that already has Node installed.
FROM node:26-slim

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
