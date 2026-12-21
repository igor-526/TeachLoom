#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LIBDIR="$ROOT/.playwright-syslibs"
if [[ -d "$LIBDIR" ]]; then
  export LD_LIBRARY_PATH="$LIBDIR${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi
cd "$ROOT"
# Пароль преподавателя локального окружения разработки; не в .env*: они попадают
# в контекст сборки образа. Явно заданная переменная окружения имеет приоритет.
export PLAYWRIGHT_TEACHER_PASSWORD="${PLAYWRIGHT_TEACHER_PASSWORD:-admin}"
exec npx playwright test "$@"
