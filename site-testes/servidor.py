#!/usr/bin/env python3
"""Servidor de teste: serve site/ com os cabeçalhos do _headers (bloco /*) e gzip em texto, como a Cloudflare faria."""
import gzip, http.server, re, sys
from pathlib import Path
RAIZ = Path(sys.argv[2] if len(sys.argv) > 2 else Path(__file__).resolve().parent.parent / 'site')
bloco = re.search(r'^/\*\n((?:  .*\n)+)', (RAIZ / '_headers').read_text(encoding='utf8'), flags=re.M).group(1)
CAB = [l.strip().split(': ', 1) for l in bloco.strip().split('\n')]
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=str(RAIZ), **k)
    def log_message(self, *a): pass
    def do_GET(self):
        caminho = self.path.split('?')[0]
        arq = RAIZ / caminho.lstrip('/')
        if caminho.endswith('/'): arq = arq / 'index.html'
        status = 200
        if not arq.is_file(): arq, status = RAIZ / '404.html', 404
        dados = arq.read_bytes()
        tipo = self.guess_type(str(arq))
        self.send_response(status)
        if tipo.startswith('text/') or 'javascript' in tipo or 'xml' in tipo or 'svg' in tipo:
            dados = gzip.compress(dados, 6); self.send_header('Content-Encoding', 'gzip')
            tipo += '; charset=utf-8' if 'charset' not in tipo else ''
        self.send_header('Content-Type', tipo); self.send_header('Content-Length', str(len(dados)))
        for k, v in CAB: self.send_header(k, v)
        self.end_headers(); self.wfile.write(dados)
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
