// Renders config text, highlighting [placeholders].
export default function Text({ children }) {
  return String(children).split(/(\[[^\]]+\])/).map((part, i) =>
    part.startsWith('[') ? <span key={i} className="placeholder">{part}</span> : part,
  )
}
