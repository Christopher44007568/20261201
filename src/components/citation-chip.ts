export class CitationChip extends HTMLElement {
  static observedAttributes = ["number", "status", "selected"];

  constructor() {
    super();
    this.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      this.dispatchEvent(
        new MouseEvent("click", { bubbles: true, composed: true }),
      );
    });
  }

  connectedCallback(): void {
    this.render();
  }

  attributeChangedCallback(): void {
    if (this.isConnected) this.render();
  }

  private render(): void {
    const number = this.getAttribute("number") ?? "";
    const review = this.getAttribute("status") === "review";
    this.setAttribute("role", "button");
    this.setAttribute("tabindex", "0");
    this.setAttribute("aria-label", `引用 ${number}${review ? "，待复核" : ""}`);
    this.innerHTML = `
      <style>
        :host {
          display: inline-flex;
          vertical-align: 0.12em;
          margin: 0 0.12em;
          cursor: pointer;
          border-radius: 5px;
          outline: none;
        }
        :host(:focus-visible) .chip {
          box-shadow: 0 0 0 3px rgb(63 100 72 / 18%);
        }
        .chip {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          min-width: 19px;
          height: 19px;
          padding: 0 5px;
          border: 1px solid #c8d4c7;
          border-radius: 5px;
          color: #36543d;
          background: #edf2ea;
          font-family: "IBM Plex Sans", "PingFang SC", sans-serif;
          font-size: 10px;
          font-weight: 650;
          line-height: 1;
          transition: background 120ms ease, border-color 120ms ease, transform 120ms ease;
        }
        :host(:hover) .chip {
          border-color: #8fa891;
          background: #e2ebdf;
          transform: translateY(-1px);
        }
        .dot {
          width: 4px;
          height: 4px;
          border-radius: 50%;
          background: #58725d;
        }
        :host([status="review"]) .chip {
          color: #8a591c;
          border-color: #dfc38e;
          background: #fbf2df;
        }
        :host([status="review"]) .dot {
          background: #b47b2f;
        }
        :host([selected]) .chip {
          color: #fff;
          border-color: #3f6448;
          background: #3f6448;
          box-shadow: 0 0 0 3px rgb(63 100 72 / 12%);
        }
        :host([selected]) .dot {
          background: #d9e5d8;
        }
      </style>
      <span class="chip"><span class="dot"></span>${number}</span>
    `;
  }
}

customElements.define("citation-chip", CitationChip);
