FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node *.mjs index.html ./
RUN mkdir /data && chown node:node /data
USER node
ENV CAMPAIGN_DB=/data/campaign.sqlite DESK_CONTAINER=1
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s CMD node -e "fetch('http://127.0.0.1:8787/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","start.mjs","--dedicated"]
