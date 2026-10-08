# syntax=docker/dockerfile:1
# Multi-stage build for the Issues Go backend (API + worker, same binary).
#
# REGISTRY lets restricted networks point at a Docker Hub mirror, e.g.
#   --build-arg REGISTRY=docker.m.daocloud.io
ARG REGISTRY=docker.io

FROM ${REGISTRY}/library/golang:1.27-alpine AS build
WORKDIR /src

# Install build deps. Falls back to a mirror when the default Alpine CDN is blocked.
RUN apk add --no-cache git ca-certificates || \
    (sed -i 's#dl-cdn.alpinelinux.org#mirrors.aliyun.com#g' /etc/apk/repositories && apk add --no-cache git ca-certificates)
ENV CGO_ENABLED=0 GOOS=linux

COPY go.mod go.sum ./
RUN go mod download

COPY . .
ARG VERSION=dev
RUN go build -trimpath -ldflags "-s -w -X main.version=${VERSION}" -o /out/issues ./cmd/api

FROM ${REGISTRY}/library/alpine:3.20 AS runtime
# Install runtime deps (mirror fallback for restricted networks), then a non-root user.
RUN (apk add --no-cache ca-certificates tzdata wget || \
     (sed -i 's#dl-cdn.alpinelinux.org#mirrors.aliyun.com#g' /etc/apk/repositories && apk add --no-cache ca-certificates tzdata wget)) \
    && adduser -D -u 10001 app
WORKDIR /app
COPY --from=build /out/issues /app/issues
USER app
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["/app/issues"]
CMD ["serve"]
