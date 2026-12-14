# One image for every script: GDAL + Node + zx, plus unzip for the CDS zips.
# GDAL >= 3.12 is required (built-in "mean" pixel function, `gdal raster calc --dialect builtin`).
# Check the tag exists before building: https://github.com/OSGeo/gdal/pkgs/container/gdal
# Once happy, pin both base images by digest (image@sha256:...) for fully reproducible builds.
ARG GDAL_TAG=ubuntu-small-3.12.1
FROM ghcr.io/osgeo/gdal:${GDAL_TAG}

RUN apt-get update && apt-get install -y --no-install-recommends unzip && rm -rf /var/lib/apt/lists/*

# Node: copy it from the official Node image rather than installing from apt/NodeSource.
COPY --from=node:25-bookworm-slim /usr/local/bin/node /usr/local/bin/node
COPY --from=node:25-bookworm-slim /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY split.mjs baseline.mjs ./

# docker-run.sh passes the script and its arguments, e.g. `split.mjs --year=1961`,
# and runs as the host user (never root) so files written to /data are owned by them.
ENTRYPOINT ["node"]
