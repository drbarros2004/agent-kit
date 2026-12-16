---
name: house-style
description: My standing patterns and anti-patterns for deliverables meant for an audience (slides, reports, write-ups, explainer pages, a talk's script). Use when writing, editing or reviewing any of them, for the text, the charts and figures, and the layout.
---

# House style

These rules hold by default for any deliverable: slides, report, write-up, explainer page, a
talk's script, in Portuguese or English. The sections up to "Charts and figures" apply to all
of them; "Slides" adds the rules for slide decks. The project's own rules (its CLAUDE.md, README or the user's prompt) win
over these when they conflict. To break one of these rules, propose it, say why, and wait for a
yes before doing it.

The examples in these rules come from other projects and only illustrate them. Never bring
them up with the user ("como no exemplo das 28 partidas"): when a change needs explaining,
state the rule itself, and only if the explanation is needed.

## Content and evidence

- Every number has a source in the project's data. Never add a numeric example the data does not
  give, and never type a chart's number by hand when the project generates it.
- A number that was only estimated is never shown as a measured result.
- No superlative ("the most distant", "the largest") unless the data was checked for it.
- A number that supports no message of its page or section goes.
- A specific detail stays only when it adds something to the claim around it. One that adds
  nothing is one more fact to verify, and some turn out wrong: in a report on a data
  partnership, "rastreamento a 30 quadros por segundo" added nothing to the description of the
  data and was wrong (the rate varies with each video), and "sem valores ausentes em passador e
  recebedor" added nothing to a sentence about how many matches were processed. The same kind
  of detail belongs where it is the point (a frame rate in a methods section that depends on
  it). Cutting is not a reason to go generic: a precise fact that carries the message ("caiu
  em todas as 28 partidas") beats a vague one ("caiu na maioria").
- Implementation detail appears only when it changes the message (a whole slide showing the
  4-line diff of a fix was cut).
- Recommendations carry their numeric evidence and the caveats the data shows.
- A decision someone else made or left open (a professor, a client, a spec) is not presented as
  ours.

## Terms and names

- Vocabulary comes from the project's own sources (its spec, proposal, code). No invented terms,
  and no borrowed jargon the project never uses.
- Every term is defined where it first appears ("uma página pinada, isto é, em uso por um
  algoritmo"), and nothing is used before it is introduced: term, table, acronym, number or case.
- Every variable of a formula is explained in a sentence ("Aluno, a externa, tem b_r = 907
  blocos"). A formula never wraps.
- The same thing has the same name everywhere. Different things never share a label, and two
  labels are never told apart only by color.
- No name that suggests something else ("configuração física" sounds like hardware).
- Spell out a term or acronym the first time and in headings; after that the short form can go
  in running text. Chart labels and table cells can use it anywhere.
- Don't cite internal files as references (a CSV, an ADR, the assignment text, a repo path),
  not even in a footnote, unless the user asks for it or the reader works in that repo.
- Don't personify tools ("o SQLite confere o resultado"). Say what we did: "comparamos com o
  resultado da mesma consulta no SQLite".

## Writing

- A heading names the subject without judging it ("O preço da árvore B+ e do índice", not
  "Configurações que pioram").
- Questions end with a question mark, headings included.
- Written prose, not speech transcribed ("Como ele relê Inscrição a cada passada…").
- No title-like fragment closed with a period and followed by the explanation, bold or not
  ("Como fazer isso. Isso é feito através de…", "**Nested-loop.** Inscrição é relida…"). Write
  the sentence, or make the fragment a real heading.
- No empty section: a numbered, named section with subsections ("4. Resultados", then "4.1 …")
  opens with a short text on the section as a whole, never its heading followed directly by
  4.1. A plain title over a numbered list ("RESULTADOS", then "1. …") needs no opening text.
- No telegraphic colon lists ("Heap: metade do arquivo. Hash: o bucket.").
- No "·" as an item separator.
- Normal font for text; monospace only for literal identifiers (field names, code).
- Not everything has to be written. When the context or the structure makes something obvious,
  leave it implicit.
- In a table, the columns the reader scans first (what, which case, the example) come before
  the explanation ("Causa | Medições | Exemplo" became "Medições | Exemplo | Causa").
- Tables never touch the heading above them or the footer below.

## Tone

Signs of AI writing that show up in deliverables, in Portuguese or English. Each one usually
adds weight to a sentence without adding a fact.

- No dashes (— or –) as connectors. Use a period, comma, colon or parentheses.
- No "not X but Y" contrast, including split across sentences ("Isso não quer dizer X. Quer
  dizer Y."). Keep it only when the negative half corrects something the reader believes.
- No closer that restates the paragraph or names what a number or chart just showed ("Isso
  mostra a importância de…", "O resultado era o mesmo nas duas versões; só a contagem mudava.").
- No sayings dressed as insight: "a questão real é", "no fundo", "the real question is",
  "X é a linguagem de Y", "Nem toda correção é grande". State the specific claim.
- No run-up before the point: "Vamos ver…", "Agora vamos olhar…", "Here's what you need to know".
- No arguing with no one: answering an objection, or rejecting an option, that appears nowhere
  else.
- Lessons and study material are exempt from the two rules above when the question is one the
  student would ask, and the answer follows with the reasoning ("Isso é coincidência? Não. Faça a
  conta com letras…").
- No forced triads: items, examples or bullets in threes only because three sounds complete.
- No inflated significance: "marca um avanço", "abre caminho para", "a pivotal moment", a
  "challenges and outlook" ending. End on the last concrete fact.
- No stock AI words, in English or their equivalents in the text's language: additionally,
  align with, bolstered, crucial, deep dive, delve, enduring, enhance, garner, highlight (verb),
  interplay, intricate, key (adjective), landscape (abstract), meticulous, pivotal, robust
  (figurative), showcase, tapestry, testament, underscore, valuable, vibrant.
- Bold only for a term where it is defined ("uma prior é **conjugada** de…"), not for whole
  sentences or emphasis.
- No list where every item has a bold label and a colon. A reference sheet (a recipe, a cheat
  sheet) may label items when the label names the case the item covers ("Beta + Binomial",
  "Normal + Normal").
- No decorative headings: Title Case, emojis, arrows, a horizontal rule between every section.
- The first sentence (or the slide subtitle) doesn't repeat the heading.
- The text talks about its subject, not about itself: no "a tabela abaixo compara", "esta seção
  está organizada por…", "estes números foram gerados a partir de…". A talk's script is exempt:
  pointing at the screen is natural when speaking. So is a study material's section on its
  sources and what it left out. So is a report, especially a formal or technical one with
  numbered subsections: a section's opening text may say what it covers ("Nesta seção, são
  resumidos os trabalhos…").

## Charts and figures

- The chart's form follows its message:
  - bars for a few values of the same order of magnitude, or to compare methods; charts that
    are compared with each other use the same form;
  - big numbers side by side only when one value dwarfs the others and that is the message;
  - before/after pairs for a comparison at two moments;
  - a heatmap for a matrix, light to dark, dark on the side the message stresses.
- The chart shows what the heading and text say about it.
- The legend is visual (color swatch and mark), not prose. If color encodes something, the
  legend says so, not the bar's label.
- A legend or caption never points elsewhere ("Ao lado, os casos…", "os 16 casos estão no
  apêndice").
- A figure that shows only one of the variants says which in the drawing itself.
- No highlight box that repeats the chart, and no visual emphasis that suggests a problem where
  there is none.
- No empty space inside a figure's drawing.
- Where a page is only text or a table, consider a figure, an example or a before/after that
  shows the point in practice.
- Redundancy only when it helps reading (a table column that repeats what a name already says,
  so the table reads on its own).

## Slides

- The title is short and generic, naming the subject. The result goes in a one-line subtitle
  under it.
- A shortened subtitle must keep the meaning of the long one.
- Footnotes only for a source citation, or an asterisk that explains a detail in one line.
- Charts are centered horizontally.
- Large font. No empty slide, and nothing touching the footer or the title.
- A figure goes beside the text when it would be small above it, with bullets (not a paragraph)
  on the other side.
- Bullets have space between them and keep their distance from a chart's legend.
- Under a figure, one short sentence. Only result slides take two or three short bullets there.
- What the speaker says can stay off the slide: the slide supports the talk, it doesn't repeat
  it.
