#!/usr/bin/env python3
"""Build the standalone Home3D technical document from its Markdown source.

Install the sole renderer dependency with:
  python3 -m pip install --user Markdown
Then run from the repository root:
  python3 tools/build_home3d_doc.py
"""
from __future__ import annotations

import html
import argparse
import re
from pathlib import Path

import markdown

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "Home3D-技術文件.md"
OUTPUT = ROOT / "docs" / "Home3D-技術文件.html"

# Fictional doorway experiment retained from the original teaching page. It
# contains no household address, scan, or photographs.
LAB = r'''<aside id="lab"><small>動手實驗　01　／　俯視圖</small><h3>這道門走得過去嗎？</h3>
<p>拖動滑桿改變門寬與人物半徑。圓心沿虛線前進，虛線外圈包含每側 2 cm 餘量。圖上每一單位代表 1 cm。</p>
<svg viewBox="0 0 320 172" role="img" aria-label="人物由左往右通過上下兩段牆之間的門洞">
<defs><pattern id="tiles" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M0 20V0H20" stroke="#c6dcd6" fill="none"/></pattern></defs>
<rect width="320" height="172" fill="url(#tiles)"/><path d="M48 86H274l-8 -6m8 6l-8 6" stroke="#466b67" stroke-dasharray="5 3" fill="none"/>
<g fill="#264759"><rect id="up" x="154" width="12" height="46.8"/><rect id="down" x="154" y="125.2" width="12" height="46.8"/></g>
<g id="body" transform="translate(48 86)"><circle id="pad" r="24" fill="none" stroke="#795327" stroke-dasharray="3 2"/><circle id="disc" r="22" fill="#007a71"/><path d="M-4 -6L5 0L-4 6" stroke="white" fill="none" stroke-width="2"/></g>
<g font-size="10" fill="#27434b"><text x="18" y="22">玄關側</text><text x="262" y="22">客廳側</text></g></svg>
<label>門洞淨寬 <output id="wo"></output><input type="range" min="35" max="110" step=".1" value="78.4" id="width"></label>
<label>人物半徑 <output id="ro"></output><input type="range" min="15" max="35" value="22" id="radius"></label>
<p id="answer" aria-live="polite"></p><button id="go">試走一次</button> <button id="narrow">試試窄門</button> <button id="reset">重設</button>
<p>試將門調到 48 cm，半徑維持 22 cm。此時恰好相切，本例採保守規則，判定無法通過。這個實驗只驗證正對門的直線通行。</p></aside>'''

LAB_SCRIPT = r'''(()=>{
const $=id=>document.getElementById(id);let frame;
function draw(run=false){cancelAnimationFrame(frame);const w=Number($('width').value),r=Number($('radius').value),R=r+2;
const free=Math.round((w-2*R)*10)/10,ok=free>0;$('wo').textContent=w.toFixed(1)+' cm';$('ro').textContent=r+' cm';
$('up').setAttribute('height',86-w/2);$('down').setAttribute('y',86+w/2);$('down').setAttribute('height',86-w/2);
$('pad').setAttribute('r',R);$('disc').setAttribute('r',r);$('disc').setAttribute('fill',ok?'#007a71':'#ad432b');
$('answer').textContent=ok?'可通過 · 圓心有 '+free.toFixed(1)+' cm 的橫向空間':free===0?'剛好相切 · 停在門前':'無法通過 · 還差 '+(-free).toFixed(1)+' cm 才剛好相切';
function move(x){$('body').setAttribute('transform','translate('+x+' 86)')}move(48);if(!run)return;
const stop=ok?274:153-Math.sqrt(Math.max(0,R*R-w*w/4));if(matchMedia('(prefers-reduced-motion: reduce)').matches){move(stop);return}
const t=performance.now();function tick(now){const x=Math.min(stop,48+Math.max(0,now-t)*.14);move(x);if(x<stop)frame=requestAnimationFrame(tick)}frame=requestAnimationFrame(tick)}
$('width').oninput=$('radius').oninput=()=>draw();$('go').onclick=()=>draw(true);
$('narrow').onclick=()=>{$('radius').value=22;$('width').value=42;draw(true)};
$('reset').onclick=()=>{$('radius').value=22;$('width').value=78.4;draw()};draw();
function count(){const c=[...document.querySelectorAll('input[type=checkbox]')];const score=$('score');if(score)score.textContent='已勾選 '+c.filter(x=>x.checked).length+' / '+c.length+'　·　僅供本頁記錄，重載即清除'}
document.querySelectorAll('input[type=checkbox]').forEach(i=>i.onchange=count);count();})();'''

STYLE = r'''
:root{color-scheme:light;--ink:#203a46;--muted:#58727a;--blue:#dcecf1;--mint:#e3f1ec;--line:#c8d9d8;--paper:#fbfdfb;--accent:#167b76}
*{box-sizing:border-box}html{scroll-behavior:auto;scroll-padding-top:68px}body{margin:0;background:linear-gradient(140deg,#edf5f5,#f7f4ed 55%,#e8f2ef);color:var(--ink);font:16px/1.82 system-ui,-apple-system,"Noto Sans TC","PingFang TC",sans-serif}
.shell{width:min(1040px,calc(100% - 32px));margin:32px auto 64px}.hero,.panel{background:var(--paper);border:1px solid #d5e3e0;border-radius:22px;box-shadow:0 14px 45px #26475912}.hero{padding:clamp(24px,6vw,64px);background:linear-gradient(125deg,#e5f1f5,#eff7f1 72%,#f8f5ec)}h1,h2,h3{line-height:1.35;color:#1f4653}h1{font-size:clamp(2rem,6vw,3.4rem);margin:.25em 0}h2{font-size:clamp(1.45rem,4vw,2rem);border-bottom:1px solid var(--line);padding-bottom:.4em;margin-top:2.2em}h3{font-size:1.22rem;margin-top:1.7em}p,li{max-width:78ch}a{color:#146d70;text-underline-offset:3px}.meta{color:var(--muted)}.panel{padding:clamp(20px,4vw,42px);margin-top:22px}.one-page{background:linear-gradient(125deg,#edf5fa,#edf6ef)}nav ul{columns:2;column-gap:2rem;padding-left:1.5rem}nav li{break-inside:avoid}blockquote{margin:1.5em 0;padding:.8em 1.2em;border-left:4px solid #73aaa0;background:#eff7f3;border-radius:0 12px 12px 0}table{border-collapse:collapse;min-width:600px;width:100%;font-size:.95rem}th,td{border:1px solid var(--line);padding:.65em .8em;text-align:left;vertical-align:top}th{background:#e8f1f2}.table-scroll{max-width:100%;overflow-x:auto;border-radius:10px}pre{overflow:auto;max-width:100%;padding:1rem;border-radius:12px;background:#edf2f3;color:#17323e;line-height:1.55;white-space:pre}.code-fold{margin:1.3em 0}.code-fold summary{cursor:pointer;color:#176d6b;padding:.35em}code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.9em}p code,li code{overflow-wrap:anywhere;word-break:break-word}svg{max-width:100%;height:auto}#lab{margin:1.5rem 0;padding:1rem;border:1px solid #b9d7ce;border-radius:16px;background:#f0f7f2}#lab label{display:grid;grid-template-columns:1fr auto;gap:.25rem .75rem;margin:.8rem 0}#lab input{grid-column:1/-1;width:100%;accent-color:var(--accent)}button{border:0;border-radius:999px;padding:.55rem 1rem;background:#286e72;color:white;font:inherit;cursor:pointer}input[type=checkbox]{accent-color:var(--accent)}img,iframe,video{max-width:100%}footer{text-align:center;padding:2rem;color:var(--muted)}
@media(max-width:520px){.shell{width:min(100% - 20px,1040px);margin:10px auto 32px}.hero,.panel{border-radius:15px}nav ul{columns:1;padding-left:1.2rem}body{font-size:15px}pre{font-size:12px;white-space:pre;overflow-x:auto}table{min-width:560px}}
.one-page table{min-width:0;width:100%;table-layout:fixed}.one-page th:first-child,.one-page td:first-child{width:28%}.one-page td,.one-page th{overflow-wrap:anywhere}td a,th a{overflow-wrap:anywhere;word-break:break-word}
@media print{body{background:white;font-size:11pt}.shell{width:100%;margin:0}.hero,.panel{box-shadow:none;border:0;padding:1rem}.code-fold>summary{display:none}.code-fold>pre{display:block!important}details:not([open])>*:not(summary){display:block!important}nav{break-after:page}h2{break-before:page}a{color:inherit;text-decoration:none}#lab{break-inside:avoid}pre,.table-scroll{overflow:visible;white-space:pre-wrap;word-break:break-word}table{min-width:0}}
'''


# Keep the standalone and embedded navigation in every regenerated copy.
CLOSE = r"""<button id="docClose" type="button" aria-label="關閉技術文件，回到 3D 模型" title="關閉，回到 3D 模型" style="position:fixed;top:max(12px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right));z-index:1000;min-width:44px;height:44px;padding:0 16px;border:1px solid #c9d6e3;border-radius:22px;background:#ffffffee;color:#1f3b57;font:600 15px/1 system-ui,sans-serif;box-shadow:0 3px 12px #0002;cursor:pointer;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)">✕ 關閉</button>
<script>
document.getElementById('docClose').addEventListener('click',()=>{
  if(window.parent!==window){window.parent.postMessage({type:'home3d-document-escape'},'*');return;}
  let sameSite=false;try{sameSite=!!document.referrer&&new URL(document.referrer).origin===location.origin;}catch{}
  if(sameSite&&history.length>1)history.back();else location.href='./';
});
</script>
"""
TUTORIAL_STYLE = """
.routes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,205px),1fr));gap:10px;margin:1.25rem 0}
.routes>div,.stool-demo{display:flex;flex-direction:column;gap:8px;padding:16px;border-radius:16px;background:#eaf5ef;border:1px solid #c4ded1;overflow-wrap:anywhere}
.routes>div:nth-child(2){background:#f9efe2;border-color:#ebd6bc}
.routes>div:nth-child(3){background:#e8eff9;border-color:#cad9eb}
.routes b,.stool-demo label{color:#15635e;font-weight:700}
.routes strong{font-size:1.16em}.routes span{font-size:.94em}
.routes>p{grid-column:1/-1;max-width:none;background:#174651;color:white;padding:16px;border-radius:14px;margin:0}
.routes>p b{display:block;color:#b3f3df}
.routes svg{width:100%;max-width:360px;align-self:center;fill:#234753;font:15px system-ui}
.stool-demo svg{width:100%;max-width:440px;align-self:center}
.stool-demo input{width:100%;min-height:44px;accent-color:#126b66}
.stool-demo output{font-weight:bold}.stool-demo button{min-height:44px;align-self:start}
.hero{padding-top:64px}.panel{min-width:0;overflow-wrap:anywhere}
@media(max-width:650px){nav ul{columns:1}.table-scroll{border-right:2px solid #bfd9d5}}
@media print{#docClose,.stool-demo button{display:none}}
"""
STOOL = r"""<section class="stool-demo" aria-label="凳子接縫練習">
<svg viewBox="0 0 340 225" role="img" aria-label="凳腳固定高四十一公分，調整座板高度觀察接縫">
<path d="M16 202H323" stroke="#30615c" stroke-width="2"/>
<path d="M52 38H68V202H52Z M180 38H196V202H180Z" fill="#946142"/>
<path d="M26 38H312" stroke="#17695f" stroke-dasharray="4 3"/>
<rect id="board" x="28" y="22" width="192" height="16" rx="2" fill="#ce8e54"/>
<text x="228" y="60" font-size="14" fill="#235c56">腳頂 41 cm</text>
<text x="225" y="193" font-size="14" fill="#235c56">地板 0 cm</text>
</svg>
<label for="seatHeight">座板中心高度（cm）</label>
<input id="seatHeight" type="range" min="39" max="47" step=".5" value="45">
<output for="seatHeight" id="seatAnswer" aria-live="polite">45 cm · 懸空 2 cm</output>
<button id="fitSeat" type="button">對齊椅腳</button></section>
<script>
(()=>{
 const slider=document.getElementById('seatHeight');
 function measure(){
   const h=Number(slider.value),gap=h-43;
   document.getElementById('board').setAttribute('y',202-4*(h+2));
   document.getElementById('seatAnswer').textContent=h+' cm · 板底 '+(h-2)+' cm · '+
      (gap===0?'剛好接觸':(gap>0?'懸空 ':'穿入 ')+Math.abs(gap)+' cm');
 }
 slider.addEventListener('input',measure);
 document.getElementById('fitSeat').onclick=()=>{slider.value=43;measure()};
 measure();
})();
</script>"""

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_pos", nargs="?", type=Path)
    parser.add_argument("output_pos", nargs="?", type=Path)
    parser.add_argument("--source", dest="source_option", type=Path)
    parser.add_argument("--output", dest="output_option", type=Path)
    args = parser.parse_args()
    source = args.source_option or args.source_pos or SOURCE
    output = args.output_option or args.output_pos or OUTPUT
    if not source.is_file():
        raise SystemExit(f"Markdown source not found: {source}")
    text = source.read_text(encoding="utf-8")
    md = markdown.Markdown(extensions=["extra", "toc", "sane_lists"], output_format="html5")
    body = md.convert(text).replace('<p><a id="stool-lab"></a></p>', '<div id="stool-lab">' + STOOL + '</div>')
    # Use the authored top-level heading as title, then make all sections
    # addressable and add a compact generated contents list.
    title_match = re.search(r"<h1[^>]*>(.*?)</h1>", body, flags=re.S)
    title = re.sub(r"<[^>]+>", "", title_match.group(1)).strip() if title_match else "Home3D-技術文件"
    body = re.sub(r"<h1[^>]*>.*?</h1>", "", body, count=1, flags=re.S)
    toc_items = re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', body, flags=re.S)
    toc = "<nav aria-label=\"目錄\"><h2>目錄</h2><ul>" + "".join(
        f'<li><a href="#{anchor}">{re.sub(r"<[^>]+>", "", label)}</a></li>' for anchor, label in toc_items
    ) + "</ul></nav>"
    # Give the authored one-page section a card treatment and put the generated
    # contents immediately after it, preserving the requested document order.
    summary = re.search(r'<h2 id="[^"]+">[^<]*一頁看懂.*?</h2>', body)
    if summary:
        next_section = re.search(r'<h2 id="[^"]+">', body[summary.end():])
        end = summary.end() + next_section.start() if next_section else len(body)
        body = body[:summary.start()] + '<section class="one-page">' + body[summary.start():end] + '</section>' + body[end:]
        # The TOC is inserted after the card and before the first numbered section.
        shortcuts = '<nav class="doc-shortcuts" aria-label="快速前往"><a href="#_1">一頁看懂</a><a href="#11-roadmap">Roadmap</a><a href="#12-wish-list">Wish list</a><a href="#13-tech-info">Tech info</a></nav>'
        body = re.sub(r'(</section>)(?=\s*<h2[^>]*>\s*00\b)', r'\1' + shortcuts + toc, body, count=1)
    else:
        # Older sources used as renderer smoke inputs may not have the finalized summary.
        body = '<section class="one-page"><h2>一頁看懂</h2><p>文件章節導覽</p>' + toc + '</section>' + body
    # Place the interactive experiment after section 06's introduction and
    # before its first subsection, retaining the editable source Markdown.
    h06 = re.search(r'<h2 id="[^"]+">\s*06\b.*?</h2>', body)
    if h06:
        intro = re.match(r'\s*<p>.*?</p>', body[h06.end():], flags=re.S)
        insert_at = h06.end() + intro.end() if intro else h06.end()
        body = body[:insert_at] + LAB + body[insert_at:]
    else:
        body += LAB
    # Long examples stay available but do not dominate the reading flow.
    def fold_code(match: re.Match[str]) -> str:
        block = match.group(0)
        lines = block.count("\n")
        return f'<details class="code-fold"><summary>展開程式碼（{lines} 行）</summary>{block}</details>' if lines >= 7 else block
    body = re.sub(r"<pre><code(?: class=\"[^\"]*\")?>.*?</code></pre>", fold_code, body, flags=re.S)
    body = re.sub(r"<table>.*?</table>", lambda m: '<div class="table-scroll">' + m.group(0) + '</div>', body, flags=re.S)
    doc = f'''<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>{html.escape(title)}</title><style>{STYLE}{TUTORIAL_STYLE}
.doc-shortcuts{{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 24px}}.doc-shortcuts a{{padding:6px 12px;border:1px solid var(--line);border-radius:999px;background:#fff;text-decoration:none}}
</style></head><body><div class="shell"><header class="hero" id="top"><p class="meta">Home3D・技術文件</p><h1>{html.escape(title)}</h1><p class="meta">離線可讀・繁體中文</p></header><main><article class="panel">{body}</article></main><footer><a href="#top">↑ 回到文件開頭</a></footer></div><script>{LAB_SCRIPT}
if(window.parent!==window){{window.addEventListener('message',event=>{{const version=event.data?.version;if(event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='home3d-build-version'||typeof version!=='string'||!/^v[0-9a-f]{{7}} · [0-9]{{4}}-[0-9]{{2}}-[0-9]{{2}} [0-9]{{2}}:[0-9]{{2}} 台北時間$/i.test(version))return;document.getElementById('buildVersion').textContent=version}})}}else{{fetch('build.json',{{cache:'no-store'}}).then(r=>{{if(!r.ok)throw Error();return r.json()}}).then(b=>{{const d=new Date(b.built_at),s=String(b.sha||'');if(!/^[0-9a-f]{{7,40}}$/i.test(s)||!Number.isFinite(d.getTime()))throw Error();const t=new Intl.DateTimeFormat('sv-SE',{{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}}).format(d);document.getElementById('buildVersion').textContent=`v${{s.slice(0,7)}} · ${{t}} 台北時間`}}).catch(()=>{{document.getElementById('buildVersion').textContent='建置資訊暫不可用'}})}};
document.addEventListener('keydown',event=>{{if(event.key==='Escape'&&window.parent!==window)window.parent.postMessage({{type:'home3d-document-escape'}},'*')}});
</script>{CLOSE}</body></html>'''
    output.write_text(doc, encoding="utf-8")
    print(f"Built {output} ({output.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
