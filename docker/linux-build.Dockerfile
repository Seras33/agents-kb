# Linux-only Electron build environment (native modules + deb/AppImage tooling).
FROM node:20-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    python3 \
    fakeroot \
    dpkg-dev \
    rpm \
    xz-utils \
    ca-certificates \
    git \
    ruby \
    ruby-dev \
    && rm -rf /var/lib/apt/lists/*

# electron-builder only ships x86 fpm; on aarch64 USE_SYSTEM_FPM needs a native gem install.
RUN gem install fpm --no-document

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate

WORKDIR /workspace
