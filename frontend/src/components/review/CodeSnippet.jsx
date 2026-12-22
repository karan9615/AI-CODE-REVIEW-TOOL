import React from "react";

const ROW = { added: "bg-added", deleted: "bg-deleted", context: "" };
const SIGN = { added: "+", deleted: "-", context: "" };

/** A few diff lines, with the commented line marked in the gutter. */
export function CodeSnippet({ rows }) {
  return (
    <div tabIndex={0} role="group" aria-label="Code this comment is about" className="overflow-x-auto font-mono text-sm leading-6">
      <table className="w-full border-collapse">
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className={ROW[row.type]} aria-current={row.target || undefined}>
              <td
                className={`w-14 select-none border-l-4 pr-3 text-right tabular-nums ${
                  row.target ? "border-accent font-bold text-accent-text" : "border-transparent text-muted"
                }`}
              >
                {row.newLine ?? row.oldLine}
              </td>
              <td className="w-5 select-none text-muted">
                {SIGN[row.type]}
                <span className="sr-only">{row.type === "context" ? "" : ` ${row.type} line`}</span>
              </td>
              <td className={`whitespace-pre pr-4 ${row.target ? "font-semibold" : ""}`}>{row.text || " "}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
