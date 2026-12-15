"""Run python3 tools/build_reference_library.py after adding an entry to BOOKS.
Uses Python Markdown like build_home3d_doc.py. Only list trusted, public files.
Standalone HTML in docs/references is maintained directly, not regenerated.
"""
from pathlib import Path
from html import escape
import markdown

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs/references'
BOOKS = [
    ('Tutorial', 'SfM 與 3DGS 互動街景漫遊', 'sfm-3dgs', None),
    ('建模與環境', '室內模型與家具資料流程（歷史版）', 'model', 'README.md'),
    ('建模與環境', '建築套圖與樓層座標', 'site', 'SITE.md'),
    ('建模與環境', '大環境圖層與分區載入', 'world', 'docs/world/README.md'),
    ('建模與環境', '離線地圖與 OSM 路網', 'map', 'data/world-anchor/README.md'),
    ('導航評估', 'Rapier 角色碰撞', 'rapier', 'tools/home3d-rapier/評估報告.md'),
    ('導航評估', 'Recast／Detour 路徑規劃', 'recast', 'tools/recast-nav/評估報告.md'),
    ('裝置驗收', 'iPad 實機驗收清單', 'ipad', 'tools/ipad-owner-check.html'),
    ('裝置驗收', 'WebXR 實機驗收指南', 'xr', 'tools/xr-manual-acceptance.md'),
    ('裝置驗收', 'WebXR 現場記錄表', 'xr-field-notes', 'tools/xr-field-notes.html'),
    ('來源與授權', '第三方模型與素材授權', 'licenses', 'docs/assets/LICENSES.md'),
]

CLOSE = """<button type="button" id="docClose" style="position:fixed;right:10px;top:8px;z-index:9999;color:white;background:#204671;border:1px solid #a7c4dd;border-radius:24px;font:600 14px system-ui;min-height:44px;padding:0 14px;cursor:pointer">✕ 關閉</button>
<script>
function closeReference(){
  if (parent !== window) parent.postMessage({type:'home3d-document-escape'}, '*');
  else if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) history.back();
  else location.href = '../#homeInfo';
}
document.getElementById('docClose').onclick = closeReference;
addEventListener('keydown', e => { if (e.key === 'Escape') closeReference(); });
</script>"""
STYLE = """body{font:16px/1.8 system-ui,sans-serif;color:#203854;max-width:52rem;margin:auto;padding:52px 5% 5%;overflow-wrap:anywhere}
h1,h2,h3{line-height:1.4;color:#163b68}h1{font-size:1.5rem}h2{font-size:1.2rem;margin-top:2em}
a{color:#165fa5}pre,code{background:#eff4fa;border-radius:6px}pre{overflow:auto;padding:1em}
table{display:block;overflow:auto;border-collapse:collapse}td,th{padding:.5em;border:1px solid #cee0ed}th{background:#eff4fa}ul{padding-left:1.3em}"""
def render(title, slug, source):
    path = OUT / (slug+'.html')
    text = (ROOT / source if source else path).read_text()
    if source and source.endswith('.md'):
        if source == 'README.md':
            text = text.split('## 更新流程')[0] + '## 網格模型方向' + text.split('## 網格模型方向')[1]
        body = markdown.markdown(text, extensions=['tables', 'fenced_code', 'sane_lists'])
        body = body.replace('<a href=', '<a target="_blank" rel="noopener" href=')
        text = f"""<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)} · 3D Home</title><style>{STYLE}</style></head>
<body><main>{body}</main></body></html>"""
    if 'id="docClose"' not in text:
        text = text.replace('</body>', CLOSE+'\n</body>')
    assert 'id="docClose"' in text
    path.write_text(text)

groups = {'tutorials': [], 'library': []}
previous = None
for category,title,slug,source in BOOKS:
    render(title,slug,source)
    tutorial = category == 'Tutorial'
    lines = groups['tutorials' if tutorial else 'library']
    if not tutorial and previous != category:
        lines.append(f'<h4>{escape(category)}</h4>')
        previous = category
    url = 'references/'+slug+'.html'
    title = escape(title)
    lines.append(f"""<details class="docPreview">
  <summary>{title}</summary>
  <div class="infoRow docDownloads">
    <a class="infoAction" href="{url}" target="_blank" rel="noopener">另開分頁 ↗</a>
    <a class="infoAction" href="{url}" download>下載 HTML</a>
  </div>
  <iframe title="{title}" data-src="{url}"></iframe>
</details>""")
index = ROOT / 'docs/index.html'
page = index.read_text()
for group, lines in groups.items():
    start, end = f'<!-- {group}:start -->', f'<!-- {group}:end -->'
    prefix, rest = page.split(start)
    _, suffix = rest.split(end)
    content = '\n'.join('          ' + line for line in '\n'.join(lines).splitlines())
    page = prefix + start + '\n' + content + '\n          ' + end + suffix
index.write_text(page)
