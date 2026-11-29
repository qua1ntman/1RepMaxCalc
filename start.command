#!/bin/sh
# Запуск локального сервера (macOS / Linux). Нужен Python 3.
cd "$(dirname "$0")"
PORT=8080
if command -v python3 >/dev/null 2>&1; then
  (sleep 1; open "http://localhost:$PORT/" 2>/dev/null || xdg-open "http://localhost:$PORT/" >/dev/null 2>&1) &
  echo "Сайт: http://localhost:$PORT  (остановить — Ctrl+C или закрыть окно)"
  python3 -m http.server $PORT
else
  echo "Python 3 не найден — открываю index.html напрямую."
  open index.html 2>/dev/null || xdg-open index.html
fi
