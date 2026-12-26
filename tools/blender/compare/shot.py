# shot.py PORT ROOT PAGE JSFILE OUT.png : run JS in PAGE (1376x1032 iframe); it returns {png:dataURL,...}
import http.server,functools,sys,threading,urllib.parse,subprocess,os,json,base64
port,root,page,js,out=int(sys.argv[1]),sys.argv[2],sys.argv[3],open(sys.argv[4]).read(),sys.argv[5]
FIN=threading.Event()
PAGE=('''<!doctype html><meta charset=utf-8><body style="margin:0;background:#222"><img src=/__hold width=1 height=1 style="position:absolute"><iframe id=f src=%s style="width:1376px;height:1032px;border:0;transform:scale(.44);transform-origin:0 0"></iframe><script>
const w=ms=>new Promise(r=>setTimeout(r,ms)),log=t=>fetch('/__log?'+encodeURIComponent(t));
f.onload=async()=>{try{const W=f.contentWindow;if(W.document.querySelector('#view3d'))for(let i=0;i<60&&(!W.__view||/正在(載入|準備)/.test(W.document.body.innerText));i++)await w(250);
const r=await W.eval('(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms));'+%s+'})()');const png=r&&r.png;if(r)delete r.png;await log(JSON.stringify(r)||'');if(png)await fetch('/__save',{method:'POST',body:png.split(',')[1]});}catch(e){await log('ERR '+e)}fetch('/__fin')}</script>'''%(json.dumps(page),json.dumps(js))).encode()
class S(http.server.ThreadingHTTPServer): request_queue_size=256; daemon_threads=True
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.mjs':'text/javascript'}
    def log_message(s,*a): pass
    def do_GET(s):
        p=s.path.split('?')[0]
        if p=='/__fin': FIN.set()
        if p=='/__hold': FIN.wait(27)
        if p=='/__log': print(urllib.parse.unquote(s.path[7:])[:1800],flush=True)
        if p.startswith('/__'):
            b=PAGE if p=='/__test' else b'ok'
            s.send_response(200);s.send_header('Content-Type','text/html');s.send_header('Content-Length',str(len(b)));s.end_headers();s.wfile.write(b);return
        super().do_GET()
    def do_POST(s):
        b=s.rfile.read(int(s.headers['Content-Length']));open(out+'.json','wb').write(b) if s.path=='/__data' else open(out,'wb').write(base64.b64decode(b))
        s.send_response(200);s.end_headers()
sv=S(('127.0.0.1',port),functools.partial(H,directory=root));threading.Thread(target=sv.serve_forever,daemon=True).start()
for f in (out,out+'.page.png'):
    if os.path.exists(f):os.remove(f)
subprocess.run(['python3',os.path.expanduser('~/.codex/tools/macos_browser_render.py'),'http://localhost:%d/__test'%port,out+'.page.png'],capture_output=True,text=True)
print('saved' if os.path.exists(out) else 'NO OUTPUT')
