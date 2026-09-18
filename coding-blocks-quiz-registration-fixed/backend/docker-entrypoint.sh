#!/bin/sh
set -e
npx prisma db push
node dist/src/server.js
