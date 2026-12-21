/**
 * Pieza Canónica (SKL-019, FL-028): visualización de texto libre respetando saltos de renglón.
 * Contraparte de lectura de `CanonicalMultilineInput`.
 */
export default function CanonicalMultilineText({ value, as: Tag = 'p', className = '', emptyLabel = '' }) {
  const text = value == null ? '' : String(value)
  if (!text.trim()) return emptyLabel ? <Tag className={className}>{emptyLabel}</Tag> : null
  return <Tag className={`whitespace-pre-line break-words ${className}`}>{text}</Tag>
}
