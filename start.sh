#!/data/data/com.termux/files/usr/bin/bash
cd /storage/emulated/0/Documents/tadpang_clone || exit 1
PORT="${PORT:-8787}"
echo "Starting Tadpang Clone (No-Login) on http://127.0.0.1:$PORT/"
exec python3 server.py
