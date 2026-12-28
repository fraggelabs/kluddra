# syntax=docker/dockerfile:1

FROM --platform=$BUILDPLATFORM node:22-alpine AS web-builder
WORKDIR /web

COPY web/package.json web/package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

COPY web/ ./
RUN npm run build

FROM --platform=$BUILDPLATFORM golang:1.27-alpine AS builder
WORKDIR /src

COPY server/go.mod server/go.sum* ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download

COPY server/ ./
RUN rm -rf ./internal/webui/dist
COPY --from=web-builder /web/dist ./internal/webui/dist

ARG TARGETOS=linux
ARG TARGETARCH=amd64
ARG VERSION=1.1.12

RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 GOOS=${TARGETOS} GOARCH=${TARGETARCH} \
    go build -trimpath \
    -ldflags="-s -w -X github.com/fraggelabs/kluddra/server/internal/config.Version=${VERSION}" \
    -o /out/kluddra ./cmd/kluddra && \
    mkdir -p /out/data

FROM gcr.io/distroless/static-debian12:nonroot
LABEL org.opencontainers.image.title="Kluddra Server"
LABEL org.opencontainers.image.description="Self-hosted notes & embedded Web App / PWA, beautifully simple"
LABEL org.opencontainers.image.source="https://github.com/fraggelabs/kluddra"

COPY --from=builder /out/kluddra /kluddra
COPY --from=builder --chown=65532:65532 /out/data /data

ENV KLUDDRA_PORT=8080 \
    KLUDDRA_DATA_DIR=/data

EXPOSE 8080
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD ["/kluddra", "healthcheck"]

ENTRYPOINT ["/kluddra"]
