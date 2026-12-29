# shiki-tex

A beautiful syntax highlighter for LaTeX code listing based on [Shiki](https://github.com/shikijs/shiki).

It is a good fit for submission systems that disable shell escape, such as [arXiv](https://info.arxiv.org/help/faq/mistakes.html), with no `minted` cache to upload.

[🚀 Playground](https://shiki-tex.vercel.app/)

## Get Started

The [Playground](https://shiki-tex.vercel.app/) offers the simplest way to generate LaTeX code listings:

1. Paste your code into the editor
2. Select your preferred language and theme
3. Copy the generated LaTeX code
4. Paste it back into your LaTeX document, as shown in [LaTeX Setup](#latex-setup)

The syntax highlighting will be automatically applied when you compile your LaTeX document.

## LaTeX Setup

The generated code needs the `listings` and `xcolor` packages. Put the color definitions ("Prelude" in the Playground) in the preamble, and the listing in the document body. With pdfLaTeX, also load `fontenc` with `T1`, so that characters such as curly quotes print correctly:

```latex
\documentclass{article}
\usepackage[T1]{fontenc}
\usepackage{listings}
\usepackage{xcolor}

% Color definitions
\definecolor{0000FF}{rgb}{0, 0, 1}

\begin{document}

% LaTeX output
\lstset{
  escapeinside={<@}{@>},
  columns=fullflexible,
  keepspaces=true,
  backgroundcolor={},
  basicstyle=\footnotesize\ttfamily,
}
\begin{lstlisting}
<@\textcolor{0000FF}{int}@> x;
\end{lstlisting}

\end{document}
```

## Installation

You can also install `shiki-tex` via npm and use it programmatically in your projects:

```bash
npm install shiki-tex
```


## Core API

```ts
import { codeToLaTeX } from 'shiki-tex';

const code = `console.log("Hello, world!");`;

const [content, colorDefs] = await codeToLaTeX(code, {
  lang: 'js',
  theme: 'light-plus',
  escapeInside: ['<@', '@>'],
});

console.log(Array.from(colorDefs.values()).join('\n'));
console.log(content);
```

`colorDefs` holds the color definitions for the preamble, and `content` is the listing for the document body.

`escapeInside` sets the markers that wrap highlighted text. If they conflict with your code, or `listings` cannot use them, `shiki-tex` switches to another pair, such as `(@`/`@)`, and writes it into the generated `\lstset`. If every pair conflicts, it throws an error.

## License

[MPL 2.0](./LICENSE)
