#!/usr/bin/env bash
set -euo pipefail

# Two-phase build: linux/arm64 and linux/amd64 images + separate node_modules volumes.
# Native modules (node-pty) must compile on the target arch; a single aarch64 container cannot produce x64.
#
# Optional skips: SKIP_DOCKER_LINUX_ARM64=1 or SKIP_DOCKER_LINUX_AMD64=1
# Volumes if a run failed: docker volume rm agents-kb-linux-node-modules-arm64 agents-kb-linux-node-modules-amd64

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE_ARM64="${AGENTS_KB_LINUX_BUILD_IMAGE_ARM64:-agents-kb:linux-build-arm64}"
IMAGE_AMD64="${AGENTS_KB_LINUX_BUILD_IMAGE_AMD64:-agents-kb:linux-build-amd64}"
VOL_ARM64="${AGENTS_KB_LINUX_NODE_MODULES_VOL_ARM64:-agents-kb-linux-node-modules-arm64}"
VOL_AMD64="${AGENTS_KB_LINUX_NODE_MODULES_VOL_AMD64:-agents-kb-linux-node-modules-amd64}"

DOCKER_PNPM_INSTALL='pnpm install --package-import-method copy'

docker_build_linux() {
  docker build --platform linux/arm64 -t "$IMAGE_ARM64" -f "$ROOT/docker/linux-build.Dockerfile" "$ROOT"
  docker build --platform linux/amd64 -t "$IMAGE_AMD64" -f "$ROOT/docker/linux-build.Dockerfile" "$ROOT"
}

run_linux_phase() {
  local platform=$1
  local image=$2
  local vol=$3
  local arch_flag=$4
  local config=$5

  docker run --platform "$platform" --rm -it \
    -e USE_SYSTEM_FPM=true \
    -v "$ROOT:/workspace" \
    -v "$vol:/workspace/node_modules" \
    -w /workspace \
    "$image" \
    sh -c "${DOCKER_PNPM_INSTALL} && pnpm build && pnpm exec -- electron-builder --linux ${arch_flag} -c ${config}"
}

docker_build_linux

if [[ "${SKIP_DOCKER_LINUX_ARM64:-0}" != "1" ]]; then
  run_linux_phase linux/arm64 "$IMAGE_ARM64" "$VOL_ARM64" --arm64 electron-builder.linux-docker-arm64.yml
fi

if [[ "${SKIP_DOCKER_LINUX_AMD64:-0}" != "1" ]]; then
  run_linux_phase linux/amd64 "$IMAGE_AMD64" "$VOL_AMD64" --x64 electron-builder.linux-docker-x64.yml
fi
