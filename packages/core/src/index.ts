import { BundledLanguage, BundledTheme, codeToHast } from 'shiki';
import { ASTWalker, HtmlAST } from './adapter';

export type EscapeInsidePair = [string, string];

const RealSpacePlaceholder = '||114space514||';

const escapeList = new Map<string, string>([
  ['\\', '\\textbackslash' + RealSpacePlaceholder],
  ['$', '\\$'],
  ['&', '\\&'],
  ['#', '\\#'],
  ['%', '\\%'],
  ['_', '\\_'],
  ['{', '\\{'],
  ['}', '\\}'],
  ['~', '\\textasciitilde' + RealSpacePlaceholder],
  ['^', '\\textasciicircum' + RealSpacePlaceholder],
]);

// listings keeps the first character of the closing marker active inside an
// escape, so highlighted text has to spell that character as `\symbol`.
const escape = (str: string, activeChar: string) => {
  let result = '';
  for (const char of str) {
    if (char === activeChar) {
      result += `\\symbol{${char.charCodeAt(0)}}`;
    } else if (escapeList.has(char)) {
      result += escapeList.get(char);
    } else {
      result += char;
    }
  }
  // Stop fonts from merging pairs such as `--`, `<<` and `''` into one glyph.
  result = result.replace(/([-<>,`'])(?=\1)|[?!](?=`)/g, '$&{}');
  // `\ ` keeps every space, and adds no extra space after punctuation.
  result = result.replaceAll(' ', '\\ ');
  return result.replaceAll(RealSpacePlaceholder, ' ');
}

const getTrimmed = (str: string) => {
  let start = 0;
  let end = str.length - 1;
  let chars = [' ', '\t', '\n'];

  while (start <= end && chars.includes(str[start])) {
    start++;
  }

  while (end >= start && chars.includes(str[end])) {
    end--;
  }

  return [
    str.slice(start, end + 1),
    str.slice(0, start),
    str.slice(end + 1)
  ]
}

const defineColor = (color: string) => {
  if (color.length === 3) {
    color = color.split('').map(c => c + c).join('');
  }
  const R = parseInt(color.slice(0, 2), 16);
  const G = parseInt(color.slice(2, 4), 16);
  const B = parseInt(color.slice(4, 6), 16);
  const r = Math.round(R / 255 * 100) / 100;
  const g = Math.round(G / 255 * 100) / 100;
  const b = Math.round(B / 255 * 100) / 100;
  const colorDef = `\\definecolor{${color}}{rgb}{${r}, ${g}, ${b}}`;
  return colorDef;
}

const colorExtract = (str: string) => {
  const colorMatch = /#([a-fA-F0-9]{3,6})/.exec(str);
  if (colorMatch) {
    const color = colorMatch[1];
    if (color.length === 3) {
      return color.split('').map(c => c + c).join('').toUpperCase();
    }
    return color.toUpperCase();
  }
  return null;
}

const fallbackEscapePairs: EscapeInsidePair[] = [
  ['<@', '@>'],
  ['(@', '@)'],
  ['|@', '@|'],
  ['[@', '@]'],
  ['/@', '@/'],
  [':@', '@:'],
  ['=@', '@='],
];

// listings misreads a marker whose first character occurs in it again, and a
// closing marker that starts with `=`. Letters, digits and TeX syntax characters
// would match the commands written inside the escape.
const isUsable = ([left, right]: EscapeInsidePair) =>
  [left, right].every(marker => marker && !/[\sA-Za-z0-9\\{}%#^]|^(.).*\1/.test(marker))
  && right[0] !== '=';

const textOf = (node: HtmlAST): string => {
  if ('children' in node) return node.children.map(textOf).join('');
  return node.type === 'text' ? node.value : '';
}

const collides = (content: string, pair: EscapeInsidePair) =>
  pair.some(marker => content.includes(marker));

// Use the first pair that is safe for this code.
const resolveEscapeInside = (content: string, preferred: EscapeInsidePair): EscapeInsidePair => {
  const pair = [preferred, ...fallbackEscapePairs].find(markers => isUsable(markers) && !collides(content, markers));
  if (!pair) {
    throw new Error('Every available escapeInside pair conflicts with the code. Pass a pair that does not occur in it.');
  }
  return pair;
}

export const codeToLaTeX = async (
  content: string,
  options: {
    lang: BundledLanguage | string,
    theme: BundledTheme | string,
    escapeInside: EscapeInsidePair,
  }
): Promise<[string, Map<string, string>]> => {
  const ast = await codeToHast(content, {
    lang: options.lang,
    theme: options.theme,
  });

  const [escapeLeft, escapeRight] = resolveEscapeInside(textOf(ast), options.escapeInside);

  const escapeText = (str: string) => escapeLeft + escape(str, escapeRight[0]) + escapeRight;

  // listings cannot read multi-byte characters directly under pdfLaTeX.
  const plainText = (str: string) =>
    str.replace(/[^\x00-\x7F]+/g, match => escapeLeft + match + escapeRight);

  const colorCache = new Map<string, string>();

  const walker = new ASTWalker<HtmlAST>();
  walker.setONodeTypeGuard(
    (node): node is HtmlAST => 'type' in (node as object) && (node as HtmlAST).type !== undefined
  );

  walker.setEnter((o, context) => {
    if (o.node.type === 'element' && o.node.tagName === 'pre') {
      if (o.node.properties.style) {
        const style = o.node.properties.style as string;
        const styles = style.split(';');
        const pendingStyleList: string[] = [];
        pendingStyleList.push(`\\lstset{`);
        pendingStyleList.push(`  escapeinside={${escapeLeft}}{${escapeRight}},\n  columns=fullflexible,\n  keepspaces=true,`);
        // Always set both: \lstset also applies to every later listing.
        let background = '{}';
        let basicStyle = '\\footnotesize\\ttfamily';
        for (const s of styles) {
          const [key, value] = s.split(':');
          const color = colorExtract(value.trim());
          if (key.trim() === 'background-color' && color && color !== 'FFFFFF') {
            if (!colorCache.has(color)) {
              const colorDef = defineColor(color);
              colorCache.set(color, colorDef);
            }
            background = `\\color{${color}}`;
          }
          if (key.trim() === 'color' && color) {
            if (color !== '000000') {
              if (!colorCache.has(color)) {
                const colorDef = defineColor(color);
                colorCache.set(color, colorDef);
              }
              basicStyle += `\\color{${color}}`;
            }
            context.fontColor = color;
          }
        }
        pendingStyleList.push(`  backgroundcolor=${background},`);
        pendingStyleList.push(`  basicstyle=${basicStyle},`);
        pendingStyleList.push("}\n");
        context.resultLaTeX += pendingStyleList.join('\n');
      }
    }
    if (o.node.type === 'element' && o.node.tagName === 'code') {
      context.resultLaTeX += `\\begin{lstlisting}\n`;
    }
    if (o.node.type === 'text') {
      const parent = o.parent?.node;
      // Spans without a color, as in `text`, are written as is.
      if (parent?.type === 'element' && parent.tagName === 'span' && colorExtract(String(parent.properties.style ?? ''))) {
        context.preparedBuffer = o.node.value;
      } else {
        context.resultLaTeX += plainText(o.node.value);
      }
    }
  });

  walker.setLeave((o, context) => {
    if (o.node.type === 'element' && o.node.tagName === 'code') {
      // The code itself must not end the listing.
      const end = '\\end{lstlisting}';
      context.resultLaTeX = context.resultLaTeX.replaceAll(end, () => escapeText(end));
      context.resultLaTeX += '\n' + end;
    }
    if (o.node.type === 'element' && o.node.tagName === 'span') {
      if (o.node.properties.style) {
        const style = o.node.properties.style as string;
        const color = colorExtract(style);
        if (color) {
          let [trimmed, before, after] = getTrimmed(context.preparedBuffer);
          context.resultLaTeX += before;
          if (color in colorCache) {
            context.resultLaTeX += `${escapeLeft}\\textcolor{${color}}{${escape(trimmed, escapeRight[0])}}${escapeRight}`;
          } if (color === context.fontColor) {
            context.resultLaTeX += plainText(trimmed);
          } else {
            const colorDef = defineColor(color);
            colorCache.set(color, colorDef);
            context.resultLaTeX += `${escapeLeft}\\textcolor{${color}}{${escape(trimmed, escapeRight[0])}}${escapeRight}`;
          }
          context.resultLaTeX += after;
        }
      }
    }
  });

  const context = await walker.walk(ast);
  return [context.resultLaTeX, colorCache];
}
