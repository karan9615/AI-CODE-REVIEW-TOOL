import React from "react";

const ROW = { added: "bg-added", deleted: "bg-deleted", context: "" };
const GUTTER = { added: "bg-added-gutter", deleted: "bg-deleted-gutter", context: "bg-sunken" };
const SIGN = { added: "+", deleted: "-", context: "" };

/** A few diff lines, with the commented line marked in the gutter. */
export function CodeSnippet({ rows, label = "Code this comment is about" }) {
  return (
    <div
      tabIndex={0}
      role="group"
      aria-label={label}
      className="overflow-x-auto rounded-lg border border-line font-mono text-[13px] leading-6"
    >
      <table className="w-full border-collapse">
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className={ROW[row.type]} aria-current={row.target || undefined}>
              <td
                className={`w-12 min-w-[3rem] select-none pl-2 pr-3 text-right tabular-nums ${
                  row.target ? "bg-accent font-semibold text-white" : `${GUTTER[row.type]} text-muted`
                }`}
              >
                {row.newLine ?? row.oldLine}
              </td>
              <td className="w-7 select-none pl-2.5 text-muted">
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
