"""Inject the pen/ink layer (ink.js) into an HTML page rendered by explain-diff-html.

usage: python add_ink.py page.html   (edits the file in place, prints its path)
"""
import sys
from pathlib import Path

page = Path(sys.argv[1])
html = page.read_text(encoding="utf-8")
assert "</body>" in html, "no </body> in page"
ink = (Path(__file__).parent / "ink.js").read_text(encoding="utf-8")
if "// Ink layer:" in html:  # re-run: swap the old ink script for the current one
    a = html.rindex("<script>", 0, html.index("// Ink layer:"))
    b = html.index("</script>", a) + len("</script>\n")
    html = html[:a] + html[b:]
i = html.rindex("</body>")
html = html[:i] + f"<script>{ink}</script>\n" + html[i:]
page.write_text(html, encoding="utf-8")
print(page)
