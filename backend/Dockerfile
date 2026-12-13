FROM node:22-bookworm-slim

WORKDIR /app

# System packages for Prisma TLS, curl/tar, and Piper C++ runtime libs
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    tar \
    openssl \
    libatomic1 \
    libstdc++6 \
    libgomp1 \
  && rm -rf /var/lib/apt/lists/*

# Install Linux x86_64 Piper neural TTS binary + 3 HuggingFace voices
RUN mkdir -p /app/piper/voices \
  && curl -L --fail --retry 3 "https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_linux_x86_64.tar.gz" -o /tmp/piper.tar.gz \
  && tar -xzf /tmp/piper.tar.gz -C /app/piper \
  && rm -f /tmp/piper.tar.gz \
  && chmod +x /app/piper/piper/piper \
  && curl -L --fail --retry 3 "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/en_US-lessac-medium.onnx" -o /app/piper/voices/en_US-lessac-medium.onnx \
  && curl -L --fail --retry 3 "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/en_US-lessac-medium.onnx.json" -o /app/piper/voices/en_US-lessac-medium.onnx.json \
  && curl -L --fail --retry 3 "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/cori/medium/en_GB-cori-medium.onnx" -o /app/piper/voices/en_GB-cori-medium.onnx \
  && curl -L --fail --retry 3 "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/cori/medium/en_GB-cori-medium.onnx.json" -o /app/piper/voices/en_GB-cori-medium.onnx.json \
  && curl -L --fail --retry 3 "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/ryan/medium/en_US-ryan-medium.onnx" -o /app/piper/voices/en_US-ryan-medium.onnx \
  && curl -L --fail --retry 3 "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/ryan/medium/en_US-ryan-medium.onnx.json" -o /app/piper/voices/en_US-ryan-medium.onnx.json

COPY package*.json ./
COPY prisma ./prisma
RUN npm ci && npx prisma generate

COPY . .
RUN npm run build && mkdir -p /app/uploads/audio /app/uploads/assets /app/uploads/sources

ENV NODE_ENV=production
ENV PORT=7860
EXPOSE 7860

CMD ["sh", "-c", "npx prisma db push --skip-generate --accept-data-loss && node dist/prisma/seed.js && node dist/src/main.js"]
