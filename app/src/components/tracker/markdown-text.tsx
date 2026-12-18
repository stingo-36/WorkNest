import { Fragment, type ReactNode } from "react";
import { Lexer, type Token, type Tokens } from "marked";

/**
 * Markdown in a personal to-do, shown formatted (2026-12-18). The text stays plain in the
 * database and in the editor; only the saved view renders it. Tokens become React
 * elements, never HTML strings, so pasted `<script>` or raw HTML shows as text. Links
 * open only for http(s) and mailto. `inline` is for text inside a button (a title, a
 * checklist item): no blocks, and links show as their words.
 */

const SAFE_HREF = /^(https?:|mailto:)/i;
const options = { gfm: true, breaks: true };

export function MarkdownText({ text, inline = false }: { text: string; inline?: boolean }) {
  if (inline) return <>{renderInline(Lexer.lexInline(text, options), false)}</>;
  return <div className="md-text">{renderBlocks(Lexer.lex(text, options))}</div>;
}

function renderBlocks(tokens: Token[]): ReactNode[] {
  return tokens.map((token, key) => {
    switch (token.type) {
      case "space":
        return null;
      case "heading": {
        const { depth, tokens: inner } = token as Tokens.Heading;
        const Tag = `h${Math.min(depth + 2, 6)}` as "h3" | "h4" | "h5" | "h6";
        return <Tag key={key} className={`md-h${Math.min(depth, 3)}`}>{renderInline(inner, true)}</Tag>;
      }
      case "paragraph":
        return <p key={key}>{renderInline((token as Tokens.Paragraph).tokens, true)}</p>;
      case "text": {
        const { tokens: inner, text } = token as Tokens.Text;
        return <p key={key}>{inner ? renderInline(inner, true) : text}</p>;
      }
      case "list": {
        const list = token as Tokens.List;
        const items = list.items.map((item, at) => (
          <li key={at} className={item.task ? "md-task" : undefined}>
            {item.task ? <input type="checkbox" checked={Boolean(item.checked)} disabled readOnly aria-label={item.checked ? "Done" : "Not done"} /> : null}
            {/* A tight list's items hold bare text; a loose one's hold paragraphs. */}
            {renderBlocks(item.tokens.filter((inner) => inner.type !== "checkbox"))}
          </li>
        ));
        return list.ordered ? <ol key={key} start={list.start || undefined}>{items}</ol> : <ul key={key}>{items}</ul>;
      }
      case "blockquote":
        return <blockquote key={key}>{renderBlocks((token as Tokens.Blockquote).tokens)}</blockquote>;
      case "code":
        return <pre key={key}><code>{(token as Tokens.Code).text}</code></pre>;
      case "hr":
        return <hr key={key} />;
      case "table": {
        const table = token as Tokens.Table;
        return (
          <div key={key} className="md-table">
            <table>
              <thead><tr>{table.header.map((cell, at) => <th key={at} style={{ textAlign: cell.align ?? undefined }}>{renderInline(cell.tokens, true)}</th>)}</tr></thead>
              <tbody>{table.rows.map((row, at) => <tr key={at}>{row.map((cell, col) => <td key={col} style={{ textAlign: cell.align ?? undefined }}>{renderInline(cell.tokens, true)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        );
      }
      default:
        // `html`, `def` and anything new: the words as written.
        return "raw" in token && token.raw.trim() ? <p key={key}>{token.raw.trim()}</p> : null;
    }
  });
}

function renderInline(tokens: Token[] | undefined, links: boolean): ReactNode[] {
  return (tokens ?? []).map((token, key) => {
    switch (token.type) {
      case "strong":
        return <strong key={key}>{renderInline((token as Tokens.Strong).tokens, links)}</strong>;
      case "em":
        return <em key={key}>{renderInline((token as Tokens.Em).tokens, links)}</em>;
      case "del":
        return <del key={key}>{renderInline((token as Tokens.Del).tokens, links)}</del>;
      case "codespan":
        return <code key={key}>{(token as Tokens.Codespan).text}</code>;
      case "br":
        return <br key={key} />;
      case "link": {
        const { href, tokens: inner } = token as Tokens.Link;
        const words = renderInline(inner, false);
        return links && SAFE_HREF.test(href)
          ? <a key={key} href={href} target="_blank" rel="noopener noreferrer">{words}</a>
          : <Fragment key={key}>{words}</Fragment>;
      }
      case "image":
        return <Fragment key={key}>{(token as Tokens.Image).text}</Fragment>;
      case "text": {
        const { tokens: inner, text } = token as Tokens.Text;
        return <Fragment key={key}>{inner ? renderInline(inner, links) : text}</Fragment>;
      }
      case "escape":
        return <Fragment key={key}>{(token as Tokens.Escape).text}</Fragment>;
      default:
        // Raw inline HTML (`html`) and anything unknown: shown as typed, never parsed.
        return <Fragment key={key}>{token.raw}</Fragment>;
    }
  });
}
