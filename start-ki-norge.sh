#!/bin/sh
# Starter den ekte ki.norge.no lokalt (mot prod-CMS, bare lesing) og mellomtjeneren
# som legger inn prototypen. Endrer ingenting i ~/ki.norge.no.
cd "$(dirname "$0")"
if ! curl -s -o /dev/null http://localhost:4321/; then
  echo "Starter ki.norge.no-frontenden …"
  (cd "$HOME/ki.norge.no" && pnpm frontend:dev:prod >/dev/null 2>&1)
  for i in $(seq 1 30); do curl -s -o /dev/null http://localhost:4321/ && break; sleep 1; done
fi
echo "ki.norge.no med prototypen: http://localhost:8090/   Oversikt: http://localhost:8090/_proto/"
exec node proxy.mjs 8090 http://localhost:4321
