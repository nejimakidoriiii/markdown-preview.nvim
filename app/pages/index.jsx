import React from "react";
import Head from "next/head";
import io from "socket.io-client";
import chart from "./chart";
import { renderDiagram } from "./diagram";
import { renderFlowchart } from "./flowchart";
import { renderDot } from "./dot";
import scrollToLine from "./scroll";

export default class PreviewPage extends React.Component {
  constructor(props) {
    super(props);

    this.preContent = null;
    this.refreshVersion = 0;
    this.timer = undefined;
    this.bufnr = -1;

    this.state = {
      name: "",
      cursor: "",
      content: "",
      pageTitle: "",
      theme: "",
      themeModeIsVisible: false,
      contentEditable: false,
      disableFilename: 1,
      linkError: "",
    };
    this.showThemeButton = this.showThemeButton.bind(this);
    this.hideThemeButton = this.hideThemeButton.bind(this);
    this.handleThemeChange = this.handleThemeChange.bind(this);
    this.openMarkdownLink = this.openMarkdownLink.bind(this);
  }

  handleThemeChange() {
    this.setState((state) => ({
      theme: state.theme === "light" ? "dark" : "light",
    }));
  }

  showThemeButton() {
    this.setState({ themeModeIsVisible: true });
  }

  hideThemeButton() {
    this.setState({ themeModeIsVisible: false });
  }

  startSocket(query) {
    if (query.bufnr === this.bufnr) return;
    this.bufnr = query.bufnr;
    if (this.socket) this.socket.close();
    if (query.bufnr !== undefined)
      window.history.replaceState(null, "", `/${query.bufnr}`);
    const socket = io({ query });
    this.socket = socket;
    socket.on("refresh_content", (data) => {
      if (this.socket === socket) this.onRefreshContent(data);
    });
    socket.on("close_page", () => this.onClose());
    if (query.bufnr !== undefined) {
      socket.on("change_bufnr", (bufnr) => this.startSocket({ bufnr }));
    }
  }

  componentDidMount() {
    const parts = window.location.pathname.split("/");
    this.startSocket(
      parts[1] === "document"
        ? { pageId: parts[2] }
        : { bufnr: Number(parts[parts.length - 1]) },
    );
  }

  componentWillUnmount() {
    this.refreshVersion++;
    clearTimeout(this.timer);
    if (this.socket) this.socket.close();
  }

  onClose() {
    this.componentWillUnmount();
    window.close();
  }

  openMarkdownLink(event) {
    if (event.defaultPrevented || event.button !== 0) return;
    const link = event.target.closest("a[data-mkdp-link]");
    if (!link || !event.currentTarget.contains(link)) return;
    event.preventDefault();
    try {
      const request = new XMLHttpRequest();
      request.open(
        "POST",
        `/_mkdp/open/${link.getAttribute("data-mkdp-link")}`,
        false,
      );
      request.setRequestHeader("X-MKDP-Source-Page", this.state.sourcePage);
      request.send();
      if (request.status !== 200)
        throw new Error("Linked document request failed");
      window.open(JSON.parse(request.responseText).url, "_blank", "noopener");
      this.setState({ linkError: "" });
    } catch (error) {
      this.setState({
        linkError: "Could not open the linked Markdown document.",
      });
    }
  }

  onRefreshContent({
    options = {},
    isActive,
    winline,
    winheight,
    cursor,
    pageTitle = "",
    theme,
    name = "",
    content,
    lineCount,
    fragment,
    sourcePage,
  }) {
    const refreshVersion = ++this.refreshVersion;
    // Theme already applied
    if (this.state.theme) {
      theme = this.state.theme;
    }
    // Define the theme according to the preferences of the system
    else if (!theme || !["light", "dark"].includes(theme)) {
      if (
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches
      ) {
        theme = "dark";
      }
    }

    const refreshContent = this.preContent !== content;
    const initialRender = this.preContent === null;
    this.preContent = content;

    const refreshScroll = () => {
      if (isActive && !options.disable_sync_scroll) {
        scrollToLine[options.sync_scroll_type || "middle"]({
          cursor: cursor[1],
          winline,
          winheight,
          len: lineCount,
        });
      }
    };

    const refreshRender = () => {
      this.setState(
        {
          cursor,
          sourcePage,
          name: ((name) => {
            let tokens = name.split(/\\|\//).pop().split(".");
            return tokens.length > 1
              ? tokens.slice(0, -1).join(".")
              : tokens[0];
          })(name),
          ...(refreshContent ? { content } : {}),
          pageTitle,
          theme,
          contentEditable: options.content_editable,
          disableFilename: options.disable_filename,
        },
        async () => {
          if (refreshContent) {
            try {
              // eslint-disable-next-line
              mermaid.initialize({
                theme: this.state.theme || "light",
                ...(options.maid || {}),
              });
              // eslint-disable-next-line
              document.querySelectorAll(".mermaid").forEach((element) => {
                try {
                  mermaid.parse(element.textContent);
                  mermaid.init(undefined, element);
                } catch (error) {
                  const message = document.createElement("pre");
                  message.textContent = error.str || String(error);
                  element.replaceWith(message);
                }
              });
            } catch (e) {}

            chart.render();
            renderDiagram(options.sequence_diagrams);
            renderFlowchart(options.flowchart_diagrams);
            const dotRendered = renderDot();
            if (initialRender && fragment) await dotRendered;
          }
          if (initialRender && fragment) {
            if (refreshVersion !== this.refreshVersion) return;
            const heading = document.getElementById(fragment);
            if (heading && /^H[1-6]$/.test(heading.tagName))
              heading.scrollIntoView();
          } else {
            refreshScroll();
          }
        },
      );
    };

    if (initialRender) {
      refreshRender();
    } else {
      if (!refreshContent) {
        refreshScroll();
      } else {
        if (this.timer) {
          clearTimeout(this.timer);
        }
        this.timer = setTimeout(() => {
          refreshRender();
        }, 16);
      }
    }
  }

  render() {
    const {
      theme,
      content,
      name,
      pageTitle,
      themeModeIsVisible,
      contentEditable,
      disableFilename,
      linkError,
    } = this.state;

    return (
      <React.Fragment>
        <Head>
          <title>{(pageTitle || "").replace(/\$\{name\}/, name)}</title>
          <link
            rel="shortcut icon"
            type="image/ico"
            href="/_static/favicon.ico"
          />
          <link rel="stylesheet" href="/_static/page.css" />
          <link rel="stylesheet" href="/_static/markdown.css" />
          <link rel="stylesheet" href="/_static/highlight.css" />
          <link rel="stylesheet" href="/_static/katex@0.15.3.css" />
          <link rel="stylesheet" href="/_static/sequence-diagram-min.css" />
          <script
            type="text/javascript"
            src="/_static/underscore-min.js"
          ></script>
          <script type="text/javascript" src="/_static/webfont.js"></script>
          <script
            type="text/javascript"
            src="/_static/snap.svg.min.js"
          ></script>
          <script
            type="text/javascript"
            src="/_static/tweenlite.min.js"
          ></script>
          <script type="text/javascript" src="/_static/mermaid.min.js"></script>
          <script
            type="text/javascript"
            src="/_static/sequence-diagram-min.js"
          ></script>
          <script
            type="text/javascript"
            src="/_static/raphael@2.3.0.min.js"
          ></script>
          <script
            type="text/javascript"
            src="/_static/flowchart@1.13.0.min.js"
          ></script>
          <script type="text/javascript" src="/_static/viz.js"></script>
          <script type="text/javascript" src="/_static/full.render.js"></script>
        </Head>
        <main data-theme={this.state.theme}>
          {linkError && <p role="alert">{linkError}</p>}
          <div
            id="page-ctn"
            contentEditable={contentEditable ? "true" : "false"}
          >
            {disableFilename == 0 && (
              <header
                id="page-header"
                onMouseEnter={this.showThemeButton}
                onMouseLeave={this.hideThemeButton}
              >
                <h3>
                  <svg
                    viewBox="0 0 16 16"
                    version="1.1"
                    width="16"
                    height="16"
                    aria-hidden="true"
                  >
                    <path
                      fill-rule="evenodd"
                      d="M3 5h4v1H3V5zm0 3h4V7H3v1zm0 2h4V9H3v1zm11-5h-4v1h4V5zm0 2h-4v1h4V7zm0 2h-4v1h4V9zm2-6v9c0 .55-.45 1-1 1H9.5l-1 1-1-1H2c-.55 0-1-.45-1-1V3c0-.55.45-1 1-1h5.5l1 1 1-1H15c.55 0 1 .45 1 1zm-8 .5L7.5 3H2v9h6V3.5zm7-.5H9.5l-.5.5V12h6V3z"
                    ></path>
                  </svg>
                  {name}
                </h3>
                {themeModeIsVisible && (
                  <label id="toggle-theme" for="theme">
                    <input
                      id="theme"
                      type="checkbox"
                      checked={theme === "dark"}
                      onChange={this.handleThemeChange}
                    />
                    <span>Dark Mode</span>
                  </label>
                )}
              </header>
            )}
            <section
              className="markdown-body"
              data-mkdp-source-page={this.state.sourcePage}
              onClick={this.openMarkdownLink}
              dangerouslySetInnerHTML={{
                __html: content,
              }}
            />
          </div>
        </main>
      </React.Fragment>
    );
  }
}
