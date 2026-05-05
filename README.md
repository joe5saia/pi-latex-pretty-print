# Pi LaTeX Pretty Print

A small [Pi](https://github.com/badlogic/pi-mono) extension that pretty-prints lightweight LaTeX-style display equations in assistant output using Unicode terminal glyphs.

It is designed for prose that contains simple math blocks, especially LLM-style explanations that use bare bracket display blocks.

## What it does

The extension intercepts completed assistant messages and rewrites supported display math blocks into terminal-friendly Unicode approximations.

Supported delimiters:

```text
[
g_t = \Delta \log(\text{real income}_t)
]
```

```tex
\[
g_t = \Delta \log(\text{real income}_t)
\]
```

```tex
$$
g_t = \Delta \log(\text{real income}_t)
$$
```

It currently handles common notation such as:

- Greek/operators like `\Delta` → `Δ`
- simple subscripts like `g_t` → `gₜ`
- simple superscripts where Unicode glyphs exist
- `\text{...}` and `\operatorname{...}`
- simple `bmatrix` blocks rendered with terminal bracket glyphs

This is not a full LaTeX renderer. It is a lightweight pretty-printer for Pi's terminal output.

## Install

Install globally from GitHub:

```bash
pi install git:github.com/joe5saia/pi-latex-pretty-print
```

Or try it for one Pi run without installing:

```bash
pi -e git:github.com/joe5saia/pi-latex-pretty-print
```

If you already have Pi open after installing, reload extensions:

```text
/reload
```

## Manual install

You can also copy the extension file directly into Pi's global extension directory:

```bash
mkdir -p ~/.pi/agent/extensions
cp extensions/latex-pretty-print.ts ~/.pi/agent/extensions/latex-pretty-print.ts
```

Then run `/reload` in Pi.

## Usage

The extension is enabled by default. Ask Pi for math explanations using display blocks like this:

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

The cleanest bivariate version is probably:

[
y_t =
\begin{bmatrix}
\text{inflation}_t \\
\Delta \log(\text{real income}_t)
\end{bmatrix}
]
```

Pi output is transformed to something like:

```text
gₜ = Δ log(real incomeₜ)

gₜ = log(real incomeₜ) - trendₜ

yₜ = ⎡ inflationₜ          ⎤
     ⎣ Δ log(real incomeₜ) ⎦
```

## Command

Toggle the extension in the current session:

```text
/latex-pretty
/latex-pretty toggle
/latex-pretty on
/latex-pretty off
```

## Testing

Run the golden end-to-end test suite:

```bash
npm test
```

The golden test loads the actual Pi extension, runs a mocked `message_end` event through it, and compares both text output and a rendered PNG golden image. Update goldens intentionally with:

```bash
npm run test:update-golden
```

Type-check with:

```bash
npm run typecheck
```

## Limitations

This extension intentionally avoids heavyweight dependencies like MathJax, TeX Live, image rendering, or terminal graphics protocols. It does not compile LaTeX; it only rewrites common math syntax to readable Unicode.

Unsupported or complex LaTeX may be left partially transformed. For exact rendering, use a dedicated MathJax/TeX-to-image pipeline instead.

## Security

Pi extensions run with your full local user permissions. Review extension code before installing third-party packages.
