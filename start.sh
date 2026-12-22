#!/bin/sh
# Starter testsiden på http://localhost:8080 (bare på denne maskinen).
cd "$(dirname "$0")" && echo "Åpne http://localhost:8080" && python3 -m http.server 8080 --bind 127.0.0.1
