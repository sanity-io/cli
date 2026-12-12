FROM node:26.13.1-slim
WORKDIR /opt/cli
COPY *.tgz /tmp/cli-packages/
RUN npm install --omit=dev --no-audit --no-fund /tmp/cli-packages/*.tgz \
    && rm -rf /tmp/cli-packages /root/.npm
ENV PATH="/opt/cli/node_modules/.bin:${PATH}" CI=true DO_NOT_TRACK=1 NO_UPDATE_NOTIFIER=1
WORKDIR /workspace
