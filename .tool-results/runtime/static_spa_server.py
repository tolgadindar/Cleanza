import http.server, socketserver, os, sys
ROOT = r"C:\Cleanza\cleanza_phase2_clean\build\web"
os.chdir(ROOT)
class SpaHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass
    def do_GET(self):
        path = self.translate_path(self.path.split("?",1)[0])
        if not os.path.exists(path) or os.path.isdir(path):
            self.path = "/index.html"
        return http.server.SimpleHTTPRequestHandler.do_GET(self)
with socketserver.TCPServer(("localhost", 5000), SpaHandler) as httpd:
    print("STATIC_SPA_SERVER=localhost:5000", flush=True)
    httpd.serve_forever()
