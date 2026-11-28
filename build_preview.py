"""Create a self-contained browser preview without starting the server."""
import json
from pathlib import Path
import server
root = Path(__file__).resolve().parent
html = (root / 'static/index.html').read_text()
css = (root / 'static/style.css').read_text()
js = (root / 'static/app.js').read_text()
start = js.index('async function api(')
end = js.index('async function refresh()', start)
config = dict(users=server.USERS, categories=server.CATEGORIES, priorities=server.PRIORITIES, transitions=server.TRANSITIONS)
adapter = 'const PREVIEW_SEED='+json.dumps(server.seed())+';\nconst PREVIEW_CONFIG='+json.dumps(config)+';\n'+(root/'preview-api.js').read_text()+'\n'
js = js[:start]+adapter+js[end:]
html = html.replace('<link rel="stylesheet" href="/style.css">','<style>'+css+'</style>').replace('<script src="/app.js"></script>','<script>'+js+'</script>')
html = html.replace('Changes are saved locally on this computer.', 'Browser preview · changes are saved in this browser.')
(root/'Campus_Desk_Preview.html').write_text(html)
print(root/'Campus_Desk_Preview.html')
