import type { ReactNode } from "react";
import { formatMoney, formatPercent } from "@/lib/format";
import { lineNet, totals, type LineItem } from "./totals";

type Row = LineItem & { id: string; description: string; detail?: string };

// Teklif ve proforma kalemleri: KDV hariç satırlar, altında KDV ve KDV dahil toplam.
export function ItemsTable({
  items,
  currency = "TRY",
  action,
}: {
  items: Row[];
  currency?: string;
  action?: (item: Row) => ReactNode;
}) {
  const sum = totals(items);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <thead className="border-b border-slate-200 text-xs text-slate-600">
          <tr>
            <th className="py-2 pr-3 font-medium">Kalem</th>
            <th className="py-2 pr-3 text-right font-medium">Adet</th>
            <th className="py-2 pr-3 text-right font-medium">Birim</th>
            <th className="py-2 pr-3 text-right font-medium">KDV</th>
            <th className="py-2 text-right font-medium">Tutar</th>
            {action ? <th className="w-px py-2" /> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {items.map((item) => (
            <tr key={item.id}>
              <td className="py-2 pr-3">
                {item.description}
                {item.detail ? <span className="ml-2 text-xs text-slate-500">{item.detail}</span> : null}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">{item.quantity}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{formatMoney(item.unit_amount, currency)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{formatPercent(item.vat_rate)}</td>
              <td className="py-2 text-right tabular-nums">{formatMoney(lineNet(item), currency)}</td>
              {action ? <td className="py-1 pl-2">{action(item)}</td> : null}
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-slate-300 text-sm">
          <tr>
            <td colSpan={4} className="pt-2 pr-3 text-right text-slate-600">
              Ara toplam (KDV hariç)
            </td>
            <td className="pt-2 text-right tabular-nums">{formatMoney(sum.net, currency)}</td>
            {action ? <td /> : null}
          </tr>
          <tr>
            <td colSpan={4} className="pr-3 text-right text-slate-600">
              KDV
            </td>
            <td className="text-right tabular-nums">{formatMoney(sum.vat, currency)}</td>
            {action ? <td /> : null}
          </tr>
          <tr className="font-semibold text-slate-900">
            <td colSpan={4} className="pr-3 text-right">
              Genel toplam (KDV dahil)
            </td>
            <td className="text-right tabular-nums">{formatMoney(sum.gross, currency)}</td>
            {action ? <td /> : null}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
