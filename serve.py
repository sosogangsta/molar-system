#!/usr/bin/env python3
"""Tiny local server for MOLAR SYSTEM. Like `python3 -m http.server`, but it tells the browser
to re-check every file, so edits to the game always show up on reload."""
import http.server
import os
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8125
os.chdir(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    with http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler) as srv:
        print(f'MOLAR SYSTEM is at http://localhost:{PORT}  (ctrl-c to stop)')
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass
