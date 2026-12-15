#!/bin/sh
set -eu

upload_dir="${UPLOAD_DIR:-/data/uploads}"
associate_dir="${ASSOCIATE_PRIVATE_DIR:-/data/associados}"
mkdir -p "$upload_dir" "$associate_dir"

# O volume montado em /data chega como root. A aplicação roda como node.
# Sem este ajuste, gravar a capa falha e o painel responde erro 500.
chown node:node "$upload_dir" "$associate_dir"
case "$upload_dir" in
  /data | /data/*)
    chown node:node /data 2>/dev/null || true
    ;;
esac

exec gosu node "$@"
