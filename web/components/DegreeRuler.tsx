import { power } from "@/lib/format";

export function DegreeRuler({ variants }: { variants: { id: number; power: string; quantity: number }[] }) {
  if (variants.length < 2) return null;
  const most = Math.max(1, ...variants.map(variant => variant.quantity));
  const empty = variants.filter(variant => !variant.quantity).length;
  const summary = `Tồn theo độ từ ${power(+variants[0].power)} đến ${power(+variants.at(-1)!.power)}${empty ? `, ${empty} độ đã hết` : ""}`;
  return <figure className="m-0">
    <div className="ruler" role="img" aria-label={summary}>
      {variants.map(variant => <span key={variant.id} data-empty={!variant.quantity}
        title={`${power(+variant.power)}: ${variant.quantity} chiếc`}
        style={variant.quantity ? { height: `${Math.max(12, variant.quantity / most * 100)}%` } : undefined} />)}
    </div>
    <figcaption className="mt-1 flex justify-between border-t border-sage/40 pt-1 text-xs tabular-nums text-ink/60">
      <span>{power(+variants[0].power)}</span>
      {empty > 0 && <span className="font-semibold text-danger">{empty} độ hết</span>}
      <span>{power(+variants.at(-1)!.power)}</span>
    </figcaption>
  </figure>;
}
