FROM node:18-slim

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy application files
COPY index.js ./
COPY icebreakers.json ./

# Create a directory for state (will be ephemeral in Cloud Run)
RUN mkdir -p /app && touch /app/icebreaker-state.json

# Run as non-root user (use existing node user from base image)
RUN chown -R node:node /app
USER node

CMD ["node", "index.js"]

