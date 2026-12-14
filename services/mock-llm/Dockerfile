FROM gcr.io/distroless/nodejs26-debian13:nonroot@sha256:98f3e55809fbef854a14bbcfc7a83e70906ff818643b60ff1c997a1c9ff49ac9
# distroless has no node on PATH; keeps `node` resolvable for exec hooks like preStop
ENV PATH=/nodejs/bin:$PATH
WORKDIR /app
COPY server.mjs .
EXPOSE 6556
HEALTHCHECK --interval=1s --timeout=2s --retries=3 --start-period=1s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:6556/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["server.mjs"]
