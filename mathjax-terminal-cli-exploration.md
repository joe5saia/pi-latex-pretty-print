# Exploration: MathJax-Based LaTeX Snippet Rendering in Ghostty

## Goal

Explore what it would look like to build a CLI tool that reads prose containing lightweight LaTeX math blocks, renders the math with MathJax, and prints the result inline in a Ghostty terminal.

The motivating input looks like ordinary text with display-math blocks written as bracket-delimited snippets:

```text
The biggest choice is what exactly to do with real income.

Better options:

1. Real income growth

[
g_t = \Delta \log(\text{real income}_t)
]

2. Deviation from trend

[
g_t = \log(\text{real income}_t) - \text{trend}_t
]

3. Year-over-year real income growth

Useful if inflation is also measured year-over-year.

The cleanest bivariate version is probably:

[
y_t =
\begin{bmatrix}
\text{inflation}_t \\
\Delta \log(\text{real income}_t)
\end{bmatrix}
]
```

The desired terminal output is the same prose, but with each math block replaced by a rendered visual approximation of the compiled equation.

---

## Why MathJax is a good fit

MathJax is a strong candidate for this specific CLI because the target content is math notation, not full LaTeX documents.

Relevant project links:

- MathJax: <https://www.mathjax.org/>
- MathJax source: <https://github.com/mathjax/MathJax>
- MathJax Node demos: <https://github.com/mathjax/MathJax-demos-node>
- MathJax documentation: <https://docs.mathjax.org/>

MathJax can accept TeX-style math input and emit SVG. That gives a clean terminal pipeline:

```text
Text with math snippets
  → parse text into prose and math blocks
  → MathJax TeX input → SVG output
  → rasterize SVG to PNG
  → print PNG inline using Ghostty-compatible terminal graphics
```

Advantages over a full TeX engine:

- Much faster startup/rendering for small equations.
- No TeX Live/Tectonic dependency.
- Safer than compiling arbitrary TeX documents.
- Good support for common equation syntax, matrices, Greek letters, superscripts/subscripts, `\text{...}`, and many AMS-style constructs.
- SVG output is easy to cache and rasterize at terminal-appropriate sizes.

Limitations:

- It is not full LaTeX.
- It does not render arbitrary LaTeX documents, packages, TikZ, custom environments, or complex preambles.
- User macros must be explicitly configured.
- Terminal display quality depends on image protocol support and cell sizing.

For the sample text, MathJax should be sufficient. Expressions such as `\Delta`, `\log`, `\text{...}`, and `\begin{bmatrix} ... \end{bmatrix}` are in MathJax's normal use case.

---

## Important input-format decision

The sample uses bare square brackets on their own lines:

```text
[
g_t = \Delta \log(\text{real income}_t)
]
```

That is human-readable, but it is ambiguous in general prose. A CLI could support it as a convenience mode, but it should probably normalize internally to standard display math delimiters:

```tex
\[
g_t = \Delta \log(\text{real income}_t)
\]
```

Recommended parser behavior:

1. Treat a line containing only `[` as the start of a display math block.
2. Treat a line containing only `]` as the end of that block.
3. Also support standard delimiters:
   - `\[ ... \]`
   - `$$ ... $$`
   - optionally inline math with `$...$` or `\(...\)`
4. Preserve all non-math prose exactly.
5. If a block fails to render, print the original block plus a concise error.

This keeps the tool pleasant for copied LLM-style explanations while remaining compatible with standard TeX math delimiters.

---

## Proposed CLI behavior

Example command names:

```bash
mjterm input.md
pbpaste | mjterm
mjterm --watch notes.md
mjterm --backend kitty input.md
mjterm --backend unicode input.md
```

Possible options:

| Option | Purpose |
| --- | --- |
| `--backend auto` | Detect Ghostty/Kitty/Sixel/ANSI support and choose best output. |
| `--backend kitty` | Emit Kitty graphics protocol directly. Best target for Ghostty if supported. |
| `--backend chafa` | Shell out to `chafa` for rapid prototyping and fallbacks. |
| `--backend unicode` | Render an approximate text fallback instead of images. |
| `--scale <n>` | Control equation size. |
| `--fg <color>` | Set equation foreground color. |
| `--bg <color>` | Set equation background color or transparency behavior. |
| `--cache-dir <path>` | Cache rendered SVG/PNG artifacts. |
| `--no-cache` | Disable cache. |
| `--strict-delimiters` | Only accept standard TeX delimiters, not bare `[`/`]` blocks. |

The first implementation should read stdin or a file, parse blocks, render each block, print prose as text, and print each equation image inline.

---

## Implementation architecture

### Recommended MVP stack

A practical MVP would be Node.js or TypeScript because MathJax's canonical server-side usage is JavaScript.

```text
TypeScript CLI
  → parse input into segments
  → render math segments with MathJax to SVG
  → rasterize SVG to PNG with sharp or resvg
  → display PNG with chafa or Kitty graphics protocol
```

Useful packages/projects to evaluate:

- MathJax npm packages: <https://www.npmjs.com/package/mathjax>
- MathJax full package: <https://www.npmjs.com/package/mathjax-full>
- Sharp SVG/PNG rasterization: <https://github.com/lovell/sharp>
- resvg-js: <https://github.com/yisibl/resvg-js>
- Chafa: <https://github.com/hpjansson/chafa>
- Kitty graphics protocol: <https://sw.kovidgoyal.net/kitty/graphics-protocol/>

### Pipeline detail

```text
1. Read input text.
2. Split into segments:
   - prose segment
   - display math segment
   - prose segment
   - display math segment
3. For each prose segment:
   - write directly to stdout.
4. For each math segment:
   - render TeX to SVG using MathJax.
   - compute a cache key from source + renderer options.
   - rasterize SVG to PNG at desired scale.
   - emit PNG inline using terminal graphics.
5. Ensure every rendered block ends with a newline so normal prose continues cleanly.
```

### Cache strategy

Cache keys should include:

- raw TeX source,
- display vs inline mode,
- MathJax version,
- configured macros,
- foreground color,
- background color,
- scale/DPI,
- rasterizer version,
- terminal cell size if the raster dimensions depend on it.

SVG can be cached separately from PNG. That allows the app to reuse MathJax output and regenerate PNGs for different terminal sizes or themes.

---

## Rendering to the terminal

### Best Ghostty-oriented path

The best long-term path is direct Kitty graphics protocol output, assuming Ghostty support is available and stable enough for the desired placement behavior.

```text
MathJax SVG → PNG → Kitty graphics escape sequence → Ghostty inline image
```

This should preserve equation quality much better than Unicode approximations.

### Fast prototype path

The fastest prototype should shell out to `chafa`:

```text
MathJax SVG → PNG → chafa PNG → stdout
```

This avoids implementing terminal protocol detection and image encoding on day one. `chafa` can choose Kitty, Sixel, or ANSI-style output depending on terminal support and flags.

Example conceptual command:

```bash
chafa --format=kitty --align=center equation.png
```

The CLI can later replace this with native Kitty output to reduce dependencies and improve placement control.

### Fallback path

If no image protocol is available, the CLI can either:

- print the original TeX block,
- convert common LaTeX commands to Unicode with a simple mapper,
- or use a heavier symbolic pretty-printer for recognized expressions.

For this project, fallback should initially be conservative: print the original TeX visibly rather than risk misleading mathematical output.

---

## Handling the sample snippets

The sample snippets are well-suited to MathJax.

### Real income growth

```tex
g_t = \Delta \log(\text{real income}_t)
```

Expected behavior: render as a single display equation with subscript `t`, uppercase delta, log operator, and text inside parentheses.

### Deviation from trend

```tex
g_t = \log(\text{real income}_t) - \text{trend}_t
```

Expected behavior: render cleanly. Note that `\text{trend}_t` applies the subscript to the text box. If the intended meaning is a trended variable, users may prefer `\text{trend}_t` or `\operatorname{trend}_t`; both should work visually.

### Bivariate vector/matrix

```tex
y_t =
\begin{bmatrix}
\text{inflation}_t \\
\Delta \log(\text{real income}_t)
\end{bmatrix}
```

Expected behavior: render as display math with a two-row bracketed column vector. This is exactly the kind of AMS-style math block where MathJax is useful.

One caution: the original pasted sample showed a single backslash after `\text{inflation}_t` in one place. Matrix rows need `\\` in TeX. The parser should not attempt to repair that automatically unless a later lint/fix mode is added.

---

## Main risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Ambiguous `[`/`]` delimiters | Support them only when they appear alone on a line; document standard `\[...\]` as preferred. |
| Incorrect terminal image placement | Prototype with `chafa`; then implement a focused Kitty backend. |
| Equations too large or too small | Add `--scale`; detect terminal cell dimensions; cache per scale. |
| Theme mismatch | Support foreground/background options and transparent PNG where possible. |
| MathJax cold-start cost | Keep a long-running process for watch mode; cache SVG/PNG output. |
| Unsupported LaTeX | Print clear errors and optionally fall back to full TeX in a future backend. |

---

## Recommended build plan

1. Build a TypeScript proof of concept that reads stdin and identifies display math blocks.
2. Use MathJax to convert each block to SVG.
3. Rasterize SVG to PNG with `sharp` or `resvg-js`.
4. Display PNGs through `chafa` first.
5. Add caching under an XDG cache directory.
6. Add Ghostty/Kitty direct image output after the rendering path is stable.
7. Add inline math support and watch mode.
8. Add a full-TeX backend only if MathJax limitations become a real problem.

---

## Conclusion

A MathJax-based CLI is a good fit for rendering explanatory math snippets in Ghostty. The most practical design is a text filter: preserve prose, detect display math blocks, render them with MathJax to SVG, rasterize to PNG, and display inline using Kitty graphics or `chafa`.

For the provided example, MathJax should render all intended equations well, especially the growth-rate equations and bivariate matrix. The main product decision is not rendering capability, but input ergonomics: supporting convenient bare `[`/`]` blocks while encouraging standard `\[...\]` delimiters for robustness.
