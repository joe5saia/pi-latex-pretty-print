# Research Report: Rendering LaTeX Blocks in a Ghostty Terminal App

## Goal

Build a terminal app, optimized for Ghostty, that accepts small LaTeX blocks and displays an approximation of the compiled output inline in the terminal.

For this problem, existing approaches fall into four broad categories:

1. Compile LaTeX to an image, then display the image in the terminal.
2. Compile LaTeX to SVG/PDF and rasterize or render it inline.
3. Use a math/layout renderer such as KaTeX, MathJax, or matplotlib instead of a full TeX engine.
4. Convert rendered output to terminal-native text/Unicode/ANSI approximations.

The most practical Ghostty-first approach is likely: **LaTeX/TeX-compatible renderer → SVG/PNG → terminal graphics protocol**, with a plain Unicode fallback.

---

## Ghostty-relevant terminal graphics options

### Ghostty

- Project: <https://ghostty.org/>
- Source: <https://github.com/ghostty-org/ghostty>
- Documentation: <https://ghostty.org/docs>

Ghostty is a modern GPU-accelerated terminal. For inline rendering, the important question is which terminal graphics protocols are available and stable enough to target.

Common terminal image protocols to investigate for Ghostty support:

- Kitty graphics protocol
- Sixel
- iTerm2 inline image protocol
- Unicode/ANSI fallback rendering

### Kitty graphics protocol

- Specification: <https://sw.kovidgoyal.net/kitty/graphics-protocol/>
- Kitty terminal: <https://github.com/kovidgoyal/kitty>

The Kitty graphics protocol is one of the most capable modern terminal image protocols. It supports inline image placement, sizing, animation, and image transfer mechanisms. If Ghostty supports this protocol well, it is probably the best target for high-quality LaTeX previews.

Relevant implementations/libraries:

- `icat`, Kitty’s built-in image display tool: <https://sw.kovidgoyal.net/kitty/kittens/icat/>
- Go library `go-kitty`: <https://github.com/richardwilkes/go-kitty>
- Rust crate `term-image` / terminal image ecosystem: <https://crates.io/search?q=kitty%20graphics>

### Sixel

- Overview: <https://en.wikipedia.org/wiki/Sixel>
- libsixel: <https://github.com/saitoha/libsixel>
- `img2sixel`: <https://github.com/saitoha/libsixel>

Sixel is older but widely supported by a number of terminals. It is useful as a compatibility target. Sixel output can be generated from PNGs and other raster formats using `libsixel` or `img2sixel`.

### iTerm2 inline images

- Protocol documentation: <https://iterm2.com/documentation-images.html>

This protocol is most useful on iTerm2 and some compatible terminals. It is not the primary Ghostty target, but apps sometimes support it as another backend.

---

## Existing LaTeX-to-image/compiler approaches

### Full LaTeX engine → DVI/PDF → image

This gives the highest fidelity for real LaTeX blocks because it uses the TeX ecosystem directly.

Typical pipeline:

```text
LaTeX source
  → latex / pdflatex / xelatex / lualatex / tectonic
  → DVI or PDF
  → SVG or PNG
  → terminal image protocol
```

Advantages:

- Highest compatibility with real LaTeX packages.
- Can support display math, text blocks, custom preambles, fonts, TikZ, etc.
- Predictable output if sandboxed and cached.

Disadvantages:

- Requires an installed TeX distribution or bundled engine.
- Compilation can be slow.
- Security risk if compiling untrusted LaTeX.
- Needs careful temporary-file and cache management.

Important tools:

#### TeX Live

- Project: <https://www.tug.org/texlive/>

The standard full TeX distribution. Very capable but large.

#### MiKTeX

- Project: <https://miktex.org/>
- Source: <https://github.com/MiKTeX/miktex>

Another major TeX distribution, especially common on Windows.

#### Tectonic

- Project: <https://tectonic-typesetting.github.io/>
- Source: <https://github.com/tectonic-typesetting/tectonic>

Tectonic is a modernized TeX engine designed to be more reproducible and easier to embed. It can fetch support files automatically and is often easier to integrate into applications than a full TeX Live dependency.

This is one of the strongest candidates for a terminal app that wants real LaTeX support without asking users to manage a huge TeX install manually.

#### latexmk

- CTAN: <https://ctan.org/pkg/latexmk>
- Documentation: <https://mg.readthedocs.io/latexmk.html>

`latexmk` automates repeated LaTeX compilation. It is useful for documents, but for small snippets it may be overkill unless the app supports larger multi-pass blocks.

#### dvipng

- Project: <https://www.nongnu.org/dvipng/>
- CTAN: <https://ctan.org/pkg/dvipng>

`dvipng` converts DVI output to PNG. This is a classic approach for rendering LaTeX equations as bitmap images.

#### dvisvgm

- Project: <https://dvisvgm.de/>
- Source: <https://github.com/mgieseki/dvisvgm>

`dvisvgm` converts DVI/EPS/PDF to SVG. SVG output is attractive because it is resolution-independent and can later be rasterized at the exact terminal cell size needed.

#### Poppler tools

- Project: <https://poppler.freedesktop.org/>
- Source: <https://gitlab.freedesktop.org/poppler/poppler>

Tools such as `pdftoppm` and `pdftocairo` can rasterize PDFs to PNG. Useful if the pipeline emits PDF first.

#### ImageMagick

- Project: <https://imagemagick.org/>
- Source: <https://github.com/ImageMagick/ImageMagick>

ImageMagick can crop, resize, convert, and post-process rendered output. It is commonly used in LaTeX-to-image scripts, though security policy around PDF/PS conversion often needs attention.

---

## Existing LaTeX rendering implementations

### latex2png

- Repository: <https://github.com/mneri/latex2png>

A simple example of the classic pipeline: write LaTeX, compile it, and convert the result to PNG. Useful as a reference for temporary-file orchestration and command-line behavior.

### tex2im

- Repository: <https://github.com/altmany/export_fig/blob/master/tex2im.m>
- CTAN/package references vary; common concept: `tex2im` converts TeX snippets to images.

The `tex2im` style of tool is a useful design pattern: wrap snippets in a minimal document, compile, crop, then export to an image.

### latexcodec / latex parsing ecosystem

- `pylatexenc`: <https://github.com/phfaist/pylatexenc>
- `plasTeX`: <https://github.com/plastex/plastex>

These are not renderers in the same way as TeX, but they are useful if the app needs to parse, sanitize, transform, or extract LaTeX snippets before rendering.

### matplotlib mathtext

- Documentation: <https://matplotlib.org/stable/users/explain/text/mathtext.html>
- Source: <https://github.com/matplotlib/matplotlib>

Matplotlib includes a TeX-like math renderer called MathText. It does not implement full LaTeX, but it can render many math expressions without requiring an external TeX installation.

This is a strong fallback path if the app only needs math fragments and wants low setup complexity.

### SymPy preview

- Documentation: <https://docs.sympy.org/latest/modules/printing.html>
- Source: <https://github.com/sympy/sympy>

SymPy has preview/printing support that can generate rendered math output via LaTeX-related backends. It is more relevant for symbolic expressions than arbitrary user-authored LaTeX blocks.

---

## Browser/web renderers that could be reused

### KaTeX

- Project: <https://katex.org/>
- Source: <https://github.com/KaTeX/KaTeX>

KaTeX is a fast JavaScript math renderer. It supports a large subset of LaTeX math, but not full LaTeX documents. It can render to HTML and MathML. A terminal app could use KaTeX to produce HTML/SVG-like structure and then rasterize it, or run it in a headless browser.

Advantages:

- Fast.
- No TeX installation required.
- Good for equations.

Disadvantages:

- Not full LaTeX.
- HTML/CSS rendering introduces another dependency if rasterized.

### MathJax

- Project: <https://www.mathjax.org/>
- Source: <https://github.com/mathjax/MathJax>
- Node adapter examples: <https://github.com/mathjax/MathJax-demos-node>

MathJax supports TeX-like math input and can output SVG. This makes it especially interesting for a terminal renderer: TeX-ish input → SVG → rasterize → terminal image protocol.

Advantages:

- Mature.
- SVG output is convenient.
- No full TeX install required.

Disadvantages:

- Primarily math, not full document LaTeX.
- JavaScript runtime dependency.

---

## Terminal image display implementations to study

### chafa

- Project: <https://hpjansson.org/chafa/>
- Source: <https://github.com/hpjansson/chafa>

`chafa` converts images to terminal output using Unicode blocks, ANSI color, Sixel, Kitty graphics, and other backends depending on terminal support. It is one of the best references for robust terminal image display and fallback behavior.

Potential use:

- Use it as an external renderer initially: `latex → png → chafa`.
- Study its terminal capability detection and backend selection.

### viu

- Source: <https://github.com/atanunq/viu>

`viu` is a small terminal image viewer written in Rust. It can render images using terminal graphics protocols or colored blocks depending on support. Useful as a compact implementation reference.

### timg

- Source: <https://github.com/hzeller/timg>

`timg` is a terminal image/video viewer with Sixel and Kitty support. It is another good reference for rendering raster images inline.

### Überzug++

- Source: <https://github.com/jstkdng/ueberzugpp>

Überzug++ is often used by terminal file managers to display images. It can be relevant if building integrations, though for a standalone Ghostty-focused app, Kitty/Sixel direct output is probably simpler.

### libsixel

- Source: <https://github.com/saitoha/libsixel>

Provides a mature Sixel encoder and command-line utilities. Useful if Sixel is a fallback target.

---

## Text/Unicode approximation approaches

If inline images are unavailable, the app can still provide approximate output using Unicode characters.

### UnicodeMath / linear math notation

- Unicode Technical Note #28: <https://unicode.org/notes/tn28/>

UnicodeMath is not a renderer, but it is a useful reference for mapping mathematical notation into readable Unicode text.

### latex2unicode-style converters

Examples:

- pylatexenc: <https://github.com/phfaist/pylatexenc>
- unicodeit: <https://github.com/svenkreiss/unicodeit>

These tools convert common LaTeX commands into Unicode equivalents. They do not handle layout like fractions, radicals, matrices, or alignment with high fidelity, but they are good fallback references.

### ASCII/Unicode formula layout

Some CAS and documentation tools render formulas using multi-line ASCII/Unicode layouts. Relevant references:

- SymPy pretty printer: <https://docs.sympy.org/latest/tutorials/intro-tutorial/printing.html>
- SymPy source: <https://github.com/sympy/sympy>

This is useful for fallback rendering, but it will not match compiled LaTeX visually.

---

## Similar user-facing applications and workflows

### Jupyter / notebook math rendering

- JupyterLab: <https://github.com/jupyterlab/jupyterlab>
- MathJax integration: <https://docs.jupyter.org/>

Jupyter commonly renders LaTeX-style math using MathJax in a browser. It is not terminal-native, but its renderer choice is relevant.

### Markdown previewers with math

Many Markdown previewers use KaTeX or MathJax:

- markdown-it-katex: <https://github.com/waylonflinn/markdown-it-katex>
- markdown-it-mathjax3: <https://github.com/tani/markdown-it-mathjax3>

These are useful references for parsing delimited math blocks and rendering them through web math engines.

### LaTeX preview in editors

Editor plugins often implement exactly this pipeline: extract a snippet, compile/render it, cache the image, then display it inline.

Examples:

- VimTeX: <https://github.com/lervag/vimtex>
- Org mode LaTeX preview: <https://orgmode.org/manual/Previewing-LaTeX-fragments.html>
- Emacs org-mode source: <https://git.savannah.gnu.org/cgit/emacs/org-mode.git>

These implementations are highly relevant because they solve:

- snippet extraction,
- preamble management,
- image caching,
- foreground/background color handling,
- scale/DPI configuration,
- cleanup of temporary files.

---

## Recommended architecture for a Ghostty-focused app

### MVP pipeline

```text
Input LaTeX block
  → wrap in minimal standalone document
  → compile with tectonic or latex/pdflatex
  → crop/rasterize to PNG or SVG
  → display inline using Kitty graphics protocol if available
  → fallback to Sixel or Unicode/ANSI
```

### Suggested implementation strategy

1. Start with external tools rather than embedding everything:
   - `tectonic` or `pdflatex`
   - `dvisvgm`, `pdftocairo`, or similar
   - `chafa` for terminal display
2. Add caching keyed by:
   - LaTeX source,
   - preamble,
   - foreground/background colors,
   - font size,
   - target cell dimensions,
   - renderer version.
3. Later replace external display commands with native Kitty graphics protocol output.
4. Add renderer backends:
   - full TeX backend for fidelity,
   - MathJax/KaTeX backend for fast math-only snippets,
   - Unicode fallback backend.

### Minimal external-command prototype

```text
latex block
  → temporary .tex file
  → tectonic --outdir cache file.tex
  → pdftocairo -png -singlefile output.pdf output
  → chafa output.png
```

If using DVI instead:

```text
latex block
  → latex file.tex
  → dvipng -T tight -D <dpi> file.dvi -o output.png
  → chafa output.png
```

If using SVG:

```text
latex block
  → latex file.tex
  → dvisvgm --no-fonts file.dvi -o output.svg
  → rasterize SVG to PNG at terminal-appropriate scale
  → display PNG via Kitty graphics protocol
```

---

## Security considerations

Compiling LaTeX is risky if the input is untrusted. TeX engines can read files, write files, invoke shell commands depending on configuration, and consume significant CPU/memory.

Mitigations:

- Disable shell escape.
- Run compilation in a temporary isolated directory.
- Use resource limits and timeouts.
- Avoid exposing arbitrary preamble/package loading in unsafe contexts.
- Consider sandboxing with OS-level tools.
- Cache only safe generated artifacts.
- Treat logs as potentially sensitive if TeX can read local paths.

References:

- TeX Live security notes: <https://www.tug.org/texlive/security.html>
- Tectonic security/reproducibility discussions: <https://github.com/tectonic-typesetting/tectonic>

---

## Key design decisions

| Decision | Options | Recommendation |
| --- | --- | --- |
| Rendering fidelity | Full TeX vs KaTeX/MathJax | Use full TeX for arbitrary blocks; KaTeX/MathJax for fast math-only mode. |
| Output format | PNG vs SVG | Use SVG internally if convenient, but rasterize to PNG for terminal graphics. |
| Terminal protocol | Kitty, Sixel, ANSI blocks | Prefer Kitty for Ghostty; fallback to Sixel or Chafa-style ANSI blocks. |
| Compiler dependency | TeX Live, Tectonic, bundled renderer | Prefer Tectonic for simpler install; support system TeX as advanced option. |
| Fallback | Error only vs approximate text | Provide Unicode/ANSI fallback for non-graphics terminals. |

---

## Most relevant implementations to study first

1. **Chafa** — terminal rendering backend and fallback behavior  
   <https://github.com/hpjansson/chafa>

2. **Kitty graphics protocol and `icat`** — high-quality inline terminal images  
   <https://sw.kovidgoyal.net/kitty/graphics-protocol/>  
   <https://sw.kovidgoyal.net/kitty/kittens/icat/>

3. **Tectonic** — embeddable/reproducible TeX compilation  
   <https://github.com/tectonic-typesetting/tectonic>

4. **dvisvgm** — TeX/DVI/PDF to SVG conversion  
   <https://github.com/mgieseki/dvisvgm>

5. **VimTeX and Org mode previews** — editor-grade LaTeX preview workflows  
   <https://github.com/lervag/vimtex>  
   <https://orgmode.org/manual/Previewing-LaTeX-fragments.html>

6. **MathJax SVG output** — fast math-only rendering path  
   <https://github.com/mathjax/MathJax>  
   <https://github.com/mathjax/MathJax-demos-node>

7. **KaTeX** — fast browser-style math rendering  
   <https://github.com/KaTeX/KaTeX>

---

## Conclusion

The existing ecosystem strongly suggests an incremental path:

1. Prototype with external tools: `tectonic`/`latex` + `pdftocairo`/`dvipng`/`dvisvgm` + `chafa`.
2. Optimize for Ghostty by emitting Kitty graphics protocol directly once the rendering pipeline is stable.
3. Add MathJax or KaTeX as a fast math-only backend.
4. Add Unicode/ANSI fallback for terminals without image support.

This avoids reimplementing TeX, uses well-tested renderers, and keeps the terminal-specific work focused on image placement, scaling, caching, and capability detection.
