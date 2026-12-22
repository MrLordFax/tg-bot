FROM node:22-bookworm-slim AS runtime
FROM python:3.12-slim-bookworm
COPY --from=runtime /usr/local/bin/node /usr/local/bin/node
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates libstdc++6 \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir 'yt-dlp[default]==2026.12.12'
WORKDIR /opt/media
COPY app.py .
USER 10001:10001
EXPOSE 10000
CMD ["python", "-B", "app.py"]
