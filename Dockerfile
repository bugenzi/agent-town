FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY web ./web
# The data volume takes this owner when Docker first creates it; the container cannot change it later.
RUN mkdir /data && chown node:node /data
USER node
ENV DATA_DIR=/data CLAUDE_PROJECTS=/claude/projects BIND=0.0.0.0 PORT=4321
EXPOSE 4321
CMD ["node", "--max-old-space-size=1024", "server/index.js"]
