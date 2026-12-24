#!/bin/sh
# Container entry point: check the data volume, apply migrations, then start the server.
set -eu

data_dir="$(dirname "${DATABASE_URL:-/data/app.db}")"

# The database must live on a mounted volume, never in the image layer.
if ! grep -q " ${data_dir} " /proc/mounts || [ ! -w "${data_dir}" ]; then
  echo "FATAL: ${data_dir} is not a writable mounted volume; refusing to start with an empty database." >&2
  exit 1
fi

# Next.js writes its cache here; the root file system is read-only, /tmp is a tmpfs.
mkdir -p /tmp/next-cache

node dist/cli/migrate.mjs
exec node server.js
