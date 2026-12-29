import { describe, expect, it } from 'vitest'

import { codeToLaTeX } from 'shiki-tex'
import { expectCompile } from './util';

describe('basic style', () => {
  it('stays monospaced when the theme text color is black', async () => {
    const [content, colorDefs] = await codeToLaTeX('int x;', {
      lang: 'c',
      theme: 'light-plus',
      escapeInside: ['<@', '@>'],
    })

    const expected = `
\\lstset{
  escapeinside={<@}{@>},
  columns=fullflexible,
  keepspaces=true,
  backgroundcolor={},
  basicstyle=\\footnotesize\\ttfamily,
}
\\begin{lstlisting}
<@\\textcolor{0000FF}{int}@> x;
\\end{lstlisting}
`.trim()
    expect(content).toBe(expected)
    await expectCompile(content, colorDefs)
  })
})

describe('escape marker collisions', () => {
  it.each([
    ['right marker', 'x = "a@>b"', ['<@', '@>'], '{(@}{@)}'],
    ['left marker', 'x = "a<@b"', ['<@', '@>'], '{(@}{@)}'],
    ['second fallback', 'x = "<@ (@"', ['<@', '@>'], '{|@}{@|}'],
    ['last fallback', 'x = "<@ (@ |@ [@ /@ :@"', ['<@', '@>'], '{=@}{@=}'],
    ['repeated character', 'x = 1', ['<@@', '@@>'], '{<@}{@>}'],
    ['repeated opening character', 'x = 1', ['||', '@>'], '{<@}{@>}'],
    ['recurring character', 'x = 1', ['(?', '.|.'], '{<@}{@>}'],
    ['TeX character', 'x = 1', ['%*', '*!'], '{<@}{@>}'],
    ['closing marker starts with =', 'x = 1', ['(?', '=@'], '{<@}{@>}'],
    ['custom markers', 'x = "(* hi *)"', ['(*', '*)'], '{<@}{@>}'],
    ['closing character in code', 'x = a * b', ['(*', '*)'], '{(*}{*)}'],
    ['no collision', 'x = "hi"', ['(*', '*)'], '{(*}{*)}'],
  ] as [string, string, [string, string], string][])('%s', async (_, code, escapeInside, markers) => {
    const [content, colorDefs] = await codeToLaTeX(code, {
      lang: 'js',
      theme: 'github-light',
      escapeInside,
    })
    expect(content).toContain(`escapeinside=${markers},`)
    await expectCompile(content, colorDefs)
  })

  it('wraps highlighted text in the pair it switched to', async () => {
    const [content] = await codeToLaTeX('x = "a@>b"', {
      lang: 'js',
      theme: 'github-light',
      escapeInside: ['<@', '@>'],
    })
    expect(content).toContain('(@\\textcolor{032F62}{"a\\symbol{64}>b"}@)')
    expect(content).not.toContain('<@')
  })

  it('checks ansi code without its escape sequences', async () => {
    const [content] = await codeToLaTeX('<\x1b[1m@\x1b[0m hello', {
      lang: 'ansi',
      theme: 'github-light',
      escapeInside: ['<@', '@>'],
    })
    expect(content).toContain('escapeinside={(@}{@)},')
  })

  it('throws when every pair occurs in the code', async () => {
    await expect(codeToLaTeX('<@ (@ |@ [@ /@ :@ =@', {
      lang: 'text',
      theme: 'github-light',
      escapeInside: ['<@', '@>'],
    })).rejects.toThrow('escapeInside')
  })
})

describe('code without highlighting', () => {
  it.each(['text', 'ansi'])('keeps the code for %s', async (lang) => {
    const [content, colorDefs] = await codeToLaTeX('hello world\n\n  a_b {c}', {
      lang,
      theme: 'github-light',
      escapeInside: ['<@', '@>'],
    })
    expect(content).toContain('\\begin{lstlisting}\nhello world\n\n  a_b {c}\n\\end{lstlisting}')
    await expectCompile(content, colorDefs)
  })
})

describe('rendering safety', () => {
  it('clears the background of an earlier dark listing', async () => {
    const options = { lang: 'c', escapeInside: ['<@', '@>'] as [string, string] }
    const [dark] = await codeToLaTeX('int a;', { ...options, theme: 'dark-plus' })
    const [light] = await codeToLaTeX('int b;', { ...options, theme: 'light-plus' })
    expect(dark).toContain('backgroundcolor=\\color{1E1E1E},')
    const [unstyled] = await codeToLaTeX('int c;', { ...options, theme: 'none' })
    expect(light).toContain('backgroundcolor={},')
    expect(unstyled).toContain('backgroundcolor={},\n  basicstyle=\\footnotesize\\ttfamily,')
  })

  it('separates characters that fonts merge', async () => {
    const [content, colorDefs] = await codeToLaTeX('x = "--- << >> \'\' ,, ?` !`"', {
      lang: 'js',
      theme: 'github-light',
      escapeInside: ['<@', '@>'],
    })
    expect(content).toContain("-{}-{}-\\ <{}<\\ >{}>\\ '{}'\\ ,{},\\ ?{}`\\ !{}`")
    await expectCompile(content, colorDefs)
  })

  it('does not let the code end the listing', async () => {
    const [content, colorDefs] = await codeToLaTeX('a\n\\end{lstlisting}\nb', {
      lang: 'text',
      theme: 'github-light',
      escapeInside: ['<@', '@>'],
    })
    expect(content.split('\\end{lstlisting}')).toHaveLength(2)
    expect(content).toContain('a\n<@\\textbackslash end\\{lstlisting\\}@>\nb')
    await expectCompile(content, colorDefs)
  })

  it.each([
    ['closing character ends the text', 'x = 1 // me@', '//\\ me\\symbol{64}}@>'],
    ['aligned comment', 'x      = 1 // a  b', '//\\ a\\ \\ b}@>'],
    ['space after punctuation', 'x = 1 // a. b: c', '//\\ a.\\ b:\\ c}@>'],
    ['accented name', 'café = 1', 'caf<@é@>'],
  ])('%s', async (_, code, expected) => {
    const [content, colorDefs] = await codeToLaTeX(code, {
      lang: 'js',
      theme: 'github-light',
      escapeInside: ['<@', '@>'],
    })
    expect(content).toContain(expected)
    await expectCompile(content, colorDefs)
  })

  it('escapes accented letters in text', async () => {
    const [content, colorDefs] = await codeToLaTeX('café', {
      lang: 'text',
      theme: 'github-light',
      escapeInside: ['<@', '@>'],
    })
    expect(content).toContain('caf<@é@>')
    await expectCompile(content, colorDefs)
  })
})
