# GDAL >= 3.12 is required (built-in "mean" pixel function, `gdal raster calc --dialect builtin`).
# Check the tag exists before building: https://github.com/OSGeo/gdal/pkgs/container/gdal
# Once happy, pin both base images by digest (image@sha256:...) for fully reproducible builds.
ARG GDAL_TAG=ubuntu-small-3.12.1
FROM ghcr.io/osgeo/gdal:${GDAL_TAG}

# Node: copy it from the official Node image rather than installing from apt/NodeSource.
COPY --from=node:22-bookworm-slim /usr/local/bin/node /usr/local/bin/node
COPY --from=node:22-bookworm-slim /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm

WORKDIR /app
COPY package.json package-lock.json* ./
# Switch to `npm ci` once package-lock.json is committed.
RUN npm install --omit=dev
COPY baseline.mjs ./

# Normally run through:  npm run baseline -- [MM-DD]   (see docker-run.sh)
ENTRYPOINT ["node", "baseline.mjs"]
