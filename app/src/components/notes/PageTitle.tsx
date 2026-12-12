import { LuSquareTerminal } from "react-icons/lu";
import { SiClaude } from "react-icons/si";

/** Pages saved by an agent through MCP start with its dot ("🟠 " Claude, "🟣 " Codex); show its logo instead. */
const SOURCES = [
  { mark: "🟠 ", label: "Saved by Claude", Icon: SiClaude, color: "#D97757" },
  { mark: "🟣 ", label: "Saved by Codex", Icon: LuSquareTerminal, color: "#7B61FF" },
];

export function PageTitle({ title }: { title: string }) {
  const source = SOURCES.find((s) => title.startsWith(s.mark));
  if (!source) return <>{title}</>;
  return (
    <>
      <source.Icon role="img" aria-label={source.label} className="mr-1.5 inline-block size-[0.9em] align-[-0.1em]" style={{ color: source.color }} />
      {title.slice(source.mark.length)}
    </>
  );
}
