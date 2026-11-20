"""Inject the post-it notes layer (notes.js) and client-side KaTeX into a page rendered by
explain-html.

usage: python add_notes.py page.html   (edits the file in place, prints its path)
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))  # render.py lives next to this script
from render import KATEX_DIST, katex_css  # noqa: E402

MARK = "// Notes layer:"
page = Path(sys.argv[1])
html = page.read_text(encoding="utf-8")
assert "</body>" in html, "no </body> in page"
if MARK in html:  # re-run: drop the old notes scripts (KaTeX + notes.js) and add the current ones
    a = html.index("<!--notes-->")
    b = html.index("<!--/notes-->") + len("<!--/notes-->\n")
    html = html[:a] + html[b:]
katex_js = (KATEX_DIST / "katex.min.js").read_text(encoding="utf-8")
notes = (HERE / "notes.js").read_text(encoding="utf-8")
# Pages built with "math": true already carry the KaTeX stylesheet (with fonts inlined).
style = "" if ".katex{" in html else f"<style>{katex_css()}</style>"
block = f"<!--notes-->{style}<script>{katex_js}</script><script>{notes}</script><!--/notes-->\n"
i = html.rindex("</body>")
page.write_text(html[:i] + block + html[i:], encoding="utf-8")
print(page)
