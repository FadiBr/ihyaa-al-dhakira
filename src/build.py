"""Builds the single self-contained presentation file from src/."""
import base64, pathlib
src = pathlib.Path(__file__).parent
b64 = lambda p, m: f"data:{m};base64," + base64.b64encode((src / "assets" / p).read_bytes()).decode()
css = (src / "style.css").read_text("utf-8")
for f in ("aref-ar", "aref-la", "readex-ar", "readex-la"):
    css = css.replace("{{%s}}" % f, b64(f + ".woff2", "font/woff2"))
html = (src / "index.html").read_text("utf-8")
html = html.replace("/*{{CSS}}*/", css).replace("/*{{JS}}*/", (src / "app.js").read_text("utf-8"))
html = html.replace('class="fallback" src="{{portrait}}"', 'class="fallback" data-portrait')
for k, f in {"portrait": "portrait", "home": "s-home", "live": "s-live", "talk": "s-talk"}.items():
    html = html.replace("{{%s}}" % k, b64(f + ".jpg", "image/jpeg"))
import re
html = re.sub(r"\{\{img:([\w.-]+)\}\}", lambda m: b64(m[1], "image/png" if m[1].endswith("png") else "image/jpeg"), html)
out = src.parent / "ihyaa-al-dhakira.html"
out.write_text(html, "utf-8")
print(out.name, round(out.stat().st_size / 1024), "KB")
