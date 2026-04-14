FROM node:20-alpine

# postgresql-client provides pg_dump for the multi-tenant migration script
# and is generally useful for operational debugging (psql, pg_dump, pg_restore).
RUN apk add --no-cache postgresql16-client

WORKDIR /app

# Copy package files and install dependencies
COPY package*.json ./
RUN npm install --production

# Copy source code and operational scripts
COPY src ./src
COPY scripts ./scripts

# Ensure backups directory exists and is writable
RUN mkdir -p /app/backups && chmod 0755 /app/backups

# Expose the application port
EXPOSE 3001

# Start the application
CMD ["node", "src/index.js"]
