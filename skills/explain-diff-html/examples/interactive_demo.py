"""Builds interactive-demo.html, a page that shows the renderer's interactive blocks
(sliders with live formulas, stat cards, callout kinds, folds, tabs) on a toy PR.
Run: python examples/interactive_demo.py"""
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent

background = r"""
<details class="fold">
<summary>Para iniciantes: o que é backoff exponencial?</summary>
<p>Quando uma chamada de rede falha, tentar de novo na hora costuma falhar de novo: o servidor
ainda está sobrecarregado. Backoff exponencial dobra a espera a cada tentativa, dando tempo
para o servidor se recuperar.</p>
</details>

<p>O cliente HTTP do projeto tenta de novo até cinco vezes. Antes deste PR, a espera entre
tentativas era fixa em 100&nbsp;ms.</p>

<div class="callout info"><span class="callout-title">Info</span>
Todos os clientes começam a tentar no mesmo instante depois de uma queda, então esperas fixas
fazem todos baterem no servidor juntos, de novo e de novo.</div>
"""

intuition = r"""
<p>A nova espera da tentativa \(n\) é exponencial, limitada por um teto, e depois sorteada
entre zero e esse valor (o <em>jitter</em>). Mexa nos controles e veja a fórmula mudar:</p>

<div class="controls">
  <label class="control"><span>\(b\) (ms)</span> <input type="range" data-var="b" min="10" max="500" step="10" value="100"> <output data-expr="b"></output></label>
  <label class="control"><span>\(n\)</span> <input type="range" data-var="n" min="0" max="8" step="1" value="3"> <output data-expr="n"></output></label>
  <label class="control"><span>\(c\) (ms)</span> <input type="range" data-var="c" min="500" max="10000" step="500" value="5000"> <output data-expr="c"></output></label>
</div>

$$d_{\max} = \min\left(c,\; b \cdot 2^{n}\right) = \min\left(\live{c},\; \live{b} \cdot 2^{\live{n}}\right) = \live{min(c, b*pow(2, n))}\ \text{ms}$$

$$d \sim \mathcal{U}\left(0,\, d_{\max}\right), \qquad \mathbb{E}[d] = \tfrac{1}{2} d_{\max} = \live{min(c, b*pow(2, n))/2}\ \text{ms}$$

<div class="stats">
  <div class="stat"><div class="stat-label">Espera máxima</div><div class="stat-value"><span data-expr="min(c, b*pow(2, n))"></span> ms</div><div class="stat-delta" data-expr="b*pow(2, n) > c ? 'no teto' : 'abaixo do teto'"></div></div>
  <div class="stat"><div class="stat-label">Espera total no pior caso (5 tentativas)</div><div class="stat-value"><span data-expr="[0,1,2,3,4].reduce((s, k) => s + min(c, b*pow(2, k)), 0)"></span> ms</div><div class="stat-delta">antes: 500 ms</div></div>
</div>

<div class="callout warn"><span class="callout-title">Cuidado</span>
Sem o teto \(c\), a oitava tentativa já esperaria \(100 \cdot 2^8 = 25{,}6\) segundos.</div>
"""

code = r"""
<p>A mudança fica toda em <code>retry.py</code>:</p>

<div class="tabs">
<div class="tab" data-label="Antes">
<pre class="language-python">def delay(attempt):
    return 0.1
</pre>
</div>
<div class="tab" data-label="Depois">
<pre class="language-python">def delay(attempt, base=0.1, cap=5.0):
    return random.uniform(0, min(cap, base * 2 ** attempt))
</pre>
</div>
<div class="tab" data-label="Diff">
<pre class="diff language-python">-def delay(attempt):
-    return 0.1
+def delay(attempt, base=0.1, cap=5.0):
+    return random.uniform(0, min(cap, base * 2 ** attempt))
</pre>
</div>
</div>

<p>No teste de carga com 2&nbsp;000 clientes religando juntos:</p>

<div class="stats">
  <div class="stat"><div class="stat-label">Latência p99</div><div class="stat-value">310 ms</div><div class="stat-delta good">&minus;62% (era 820 ms)</div></div>
  <div class="stat"><div class="stat-label">Taxa de erro</div><div class="stat-value">0,4%</div><div class="stat-delta good">&minus;8,1 p.p.</div></div>
  <div class="stat"><div class="stat-label">Tempo até recuperar</div><div class="stat-value">9 s</div><div class="stat-delta bad">+2 s</div></div>
</div>

<div class="callout success"><span class="callout-title">Resultado</span>
O servidor deixa de receber picos sincronizados depois de uma queda.</div>

<div class="callout danger"><span class="callout-title">Atenção</span>
<code>delay()</code> agora pode devolver 0, então nenhum chamador pode depender de uma espera mínima.</div>
"""

# erf(z) by Abramowitz & Stegun 7.1.26 (error < 1.5e-7), for P(|X - mu| < k sigma) = erf(k / sqrt 2).
ERF = "((z) => 1 - (((((1.061405429*(1/(1+0.3275911*z)) - 1.453152027)*(1/(1+0.3275911*z)) + 1.421413741)*(1/(1+0.3275911*z)) - 0.284496736)*(1/(1+0.3275911*z)) + 0.254829592)*(1/(1+0.3275911*z))) * exp(-z*z))(k/SQRT2)"

plot = r"""
<p>Um gráfico também acompanha os sliders. Aqui, a densidade da normal: mova \(\mu\) para
deslocar a curva, \(\sigma\) para achatá-la, e \(k\) para mudar a faixa sombreada
\(\mu \pm k\sigma\).</p>

<div class="playground">
  <div class="controls">
    <label class="control"><span>\(\mu\)</span> <input type="range" data-var="mu" min="-2" max="2" step="0.1" value="0"> <output data-expr="mu.toFixed(1)"></output></label>
    <label class="control"><span>\(\sigma\)</span> <input type="range" data-var="sigma" min="0.5" max="2.5" step="0.05" value="1"> <output data-expr="sigma.toFixed(2)"></output></label>
    <label class="control"><span>\(k\)</span> <input type="range" data-var="k" min="0.25" max="3" step="0.25" value="1"> <output data-expr="k.toFixed(2)"></output></label>
  </div>
  <svg class="plot" data-fn="exp(-((x-mu)**2)/(2*sigma**2))/(sigma*sqrt(2*PI))"
       data-x="-5 5" data-y="0 0.8" data-shade-from="mu-k*sigma" data-shade-to="mu+k*sigma"
       role="img" aria-label="Densidade da normal com a faixa mu mais ou menos k sigma sombreada"></svg>
</div>

$$f(x) = \frac{1}{\sigma\sqrt{2\pi}}\, e^{-\frac{(x-\mu)^2}{2\sigma^2}}, \qquad f(\mu) = \frac{1}{\live{sigma.toFixed(2)}\sqrt{2\pi}} = \live{(1/(sigma*sqrt(2*PI))).toFixed(3)}$$

<div class="stats">
  <div class="stat"><div class="stat-label">Faixa sombreada</div><div class="stat-value"><span data-expr="(mu-k*sigma).toFixed(2)"></span> a <span data-expr="(mu+k*sigma).toFixed(2)"></span></div></div>
  <div class="stat"><div class="stat-label">\(P(|X-\mu| &lt; k\sigma)\)</div><div class="stat-value"><span data-expr="(100*ERF).toFixed(1) + '%'"></span></div><div class="stat-delta">não depende de \(\mu\) nem de \(\sigma\)</div></div>
</div>
""".replace("ERF", ERF)

spec = {
    "title": "Backoff exponencial com jitter no cliente HTTP",
    "subtitle": "Página de exemplo dos blocos interativos: sliders, gráficos, stats, callouts, folds e abas",
    "slug": "interactive-demo",
    "math": True,
    "language": "python",
    "sections": [
        {"id": "background", "heading": "Contexto", "html": background},
        {"id": "intuition", "heading": "Intuição", "html": intuition},
        {"id": "code", "heading": "Código", "html": code},
        {"id": "plot", "heading": "Gráfico ao vivo: a normal", "html": plot},
    ],
    "quiz": [{
        "question": "Com b = 100 ms e c = 5000 ms, qual é a espera máxima na tentativa n = 6?",
        "options": [
            {"text": "6400 ms", "correct": False, "feedback": "Esqueceu o teto c."},
            {"text": "5000 ms", "correct": True, "feedback": "100 · 2⁶ = 6400 passa do teto, então vale c."},
            {"text": "600 ms", "correct": False},
        ],
    }],
}

spec_path = HERE / "interactive-demo.json"
spec_path.write_text(json.dumps(spec, ensure_ascii=False, indent=1), encoding="utf-8")
subprocess.run([sys.executable, str(HERE.parent / "render.py"), str(spec_path),
                "-o", str(HERE / "interactive-demo.html")], check=True)
spec_path.unlink()
