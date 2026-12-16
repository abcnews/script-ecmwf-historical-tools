# One image for every script: GDAL + Node + zx.
# GDAL >= 3.12 is required (built-in "mean" pixel function, `gdal raster calc --dialect builtin`).
# Must be alpine-normal, not alpine-small: only normal has the netCDF driver that historical/02.split.mjs needs.
# Check the tag exists before building: https://github.com/OSGeo/gdal/pkgs/container/gdal
# Once happy, pin the base image by digest (image@sha256:...) for fully reproducible builds.
ARG GDAL_TAG=alpine-normal-3.12.1
FROM ghcr.io/osgeo/gdal:${GDAL_TAG}

# Node and npm from Alpine's own packages (built for musl, dependencies resolved by apk).
# bash is included because zx defaults to it and Alpine only ships sh.
# wget (GNU, not BusyBox's) downloads the forecasts for model-bias/model-bias-adjustment.mjs.
RUN apk add --no-cache nodejs npm bash wget python3

# ECMWF's Python clients, called from the Node scripts through lib/python.mjs.
# A venv because Alpine blocks pip installs into the system Python. --system-site-packages keeps
# GDAL's own Python bindings visible. First on the PATH, so `python3` is the venv's.
RUN python3 -m venv --system-site-packages /opt/venv \
  && /opt/venv/bin/pip install --no-cache-dir "ecmwf-datastores-client==0.6.*"
ENV PATH="/opt/venv/bin:$PATH"

ENV HDF5_DISABLE_VERSION_CHECK=1
# Don't write .aux.xml sidecar files next to the data
ENV GDAL_PAM_ENABLED=NO

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# Every script folder (historical/, model-bias/, ...). .dockerignore keeps data/ and the rest out,
# so a new folder needs no change here.
COPY . ./

# No entrypoint: docker-run.sh passes the interpreter, script and arguments,
# e.g. `node historical/02.split.mjs --year=1961`, and runs as the host user (never root)
# so files written to /data are owned by them.
