import { escape } from "./utils";

const dot = (md) => {
  const temp = md.renderer.rules.fence.bind(md.renderer.rules);
  md.renderer.rules.fence = (tokens, idx, options, env, slf) => {
    const token = tokens[idx];
    try {
      if (
        token.info &&
        (token.info.trim() === "dot" || token.info.trim() === "graphviz")
      ) {
        const code = token.content.trim();
        return `<div class="dot">${escape(code)}</div>`;
      }
    } catch (e) {
      console.error(`Parse flowchart Error: `, e);
    }
    return temp(tokens, idx, options, env, slf);
  };
};

export const renderDot = () => {
  const items = Array.from(document.querySelectorAll(".dot"));
  if (!items.length) return Promise.resolve();
  const viz = new Viz();
  return Promise.all(
    items.map((item) =>
      viz
        .renderSVGElement(item.textContent)
        .then((svg) => {
          item.textContent = "";
          item.appendChild(svg);
        })
        .catch((e) => {
          console.error(`Parse dot Error: ${e}`);
        }),
    ),
  );
};

export default dot;
