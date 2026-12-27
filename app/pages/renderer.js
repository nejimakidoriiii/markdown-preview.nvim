import MarkdownIt from "markdown-it";
import hljs from "highlight.js";
import emoji from "markdown-it-emoji";
import taskLists from "markdown-it-task-lists";
import footnote from "markdown-it-footnote";
import markdownItAnchor from "markdown-it-anchor";
import markdownItToc from "markdown-it-toc-done-right";
import markdownDeflist from "markdown-it-deflist";
import parse5 from "parse5";
import mk from "./katex";
import chart from "./chart";
import diagram from "./diagram";
import dot from "./dot";
import flowchart from "./flowchart";
import image from "./image";
import linenumbers from "./linenumbers";
import markdownImSize from "./markdown-it-imsize";
import mkitMermaid from "./mermaid";
import { meta } from "./meta";
import blockUml from "./blockPlantuml";
import codeUml from "./plantuml";
import { escape } from "./utils";

const anchorSymbol =
  '<svg class="octicon octicon-link" viewBox="0 0 16 16" version="1.1" width="16" height="16" aria-hidden="true"><path fill-rule="evenodd" d="M4 9h1v1H4c-1.5 0-3-1.69-3-3.5S2.55 6 4 6h3c1.45 0 3 1.22 3 3.5 0 .53-.14 1.03-.31 1.5H8.53c.25-.44.47-.94.47-1.5C9 8.22 7.97 7 7 7H4c-.97 0-2 1.22-2 2.5S2.03 12 4 12h1v1H4zm9-5h-1v1h1c1.25 0 2 1.22 2 2.5S13.98 10 13 10h-3c-.97 0-2-1.22-2-2.5 0-.56.22-1.06.47-1.5H7.31C7.14 6.47 7 6.97 7 7.5 7 9.78 8.55 11 10 11h3c1.45 0 3-1.72 3-3.5S14.5 4 13 4z"></path></svg>';

export function renderMarkdown(content, options, registerLink, registerImage) {
  const md = new MarkdownIt({
    html: true,
    xhtmlOut: true,
    breaks: false,
    langPrefix: "language-",
    linkify: true,
    typographer: true,
    quotes: "“”‘’",
    highlight(str, lang) {
      if (lang && hljs.getLanguage(lang)) {
        try {
          return `<pre class="hljs"><code>${hljs.highlight(lang, str, true).value}</code></pre>`;
        } catch (error) {
          return `<pre class="hljs"><code>${escape(str)}</code></pre>`;
        }
      }
      return `<pre class="hljs"><code>${escape(str)}</code></pre>`;
    },
    ...options.mkit,
  });
  if (options.hide_yaml_meta === undefined || options.hide_yaml_meta === 1) {
    md.use(
      meta([
        ["---", "\\.\\.\\."],
        ["---", "\\.\\.\\."],
      ]),
    );
  }
  md.use(mk, { throwOnError: false, errorColor: " #cc0000", ...options.katex })
    .use(blockUml, options.uml)
    .use(codeUml, options.uml)
    .use(emoji)
    .use(taskLists)
    .use(markdownDeflist)
    .use(footnote)
    .use(image)
    .use(markdownImSize)
    .use(linenumbers)
    .use(mkitMermaid)
    .use(chart.chartPlugin)
    .use(diagram)
    .use(flowchart)
    .use(dot)
    .use(markdownItAnchor, {
      permalink: true,
      permalinkBefore: true,
      permalinkSymbol: anchorSymbol,
      permalinkClass: "anchor",
    })
    .use(markdownItToc, { listType: "ul", ...options.toc });

  const tree = parse5.parseFragment(md.render(content.join("\n")), {
    scriptingEnabled: true,
  });
  const pending = [tree];
  while (pending.length) {
    const node = pending.pop();
    if (node.namespaceURI === "http://www.w3.org/1999/xhtml") {
      node.attrs = node.attrs.filter((attr) => attr.name !== "data-mkdp-link");
      if (node.tagName === "a") {
        const href = node.attrs.find((attr) => attr.name === "href");
        const key = href && registerLink(href.value);
        if (key) node.attrs.push({ name: "data-mkdp-link", value: key });
      }
      if (node.tagName === "img") {
        const src = node.attrs.find((attr) => attr.name === "src");
        if (src && src.value.startsWith("/_local_image_")) {
          src.value = registerImage(src.value.slice("/_local_image_".length));
        }
      }
    }
    if (node.childNodes) {
      for (let i = node.childNodes.length - 1; i >= 0; i--)
        pending.push(node.childNodes[i]);
    }
  }
  return parse5.serialize(tree);
}
