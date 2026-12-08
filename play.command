#!/bin/sh
# Double-click (or run) to play MOLAR SYSTEM. Serves this folder locally and opens the game.
cd "$(dirname "$0")" || exit 1
PORT=8125
( sleep 1; open "http://localhost:$PORT" ) &
exec python3 serve.py "$PORT"
