import type { ReactNode } from "react";

// The roles keep it a table for screen readers when CSS stacks the cells in a narrow container.

interface Column {
  label: string;
  /** Such as "w-36". Leave it out for the column that takes the rest. */
  className?: string;
  /** Read aloud only, for a column of buttons */
  hidden?: boolean;
}

/** Put it in <Panel flush>. Its children are <Row>s. */
export function Table({ columns, caption, children }: { columns: Column[]; caption?: string; children: ReactNode }) {
  return (
    <div className="@container">
      <table role="table" className="data-table">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead role="rowgroup">
          <tr role="row">
            {columns.map(({ label, className, hidden }) => (
              <th key={label} role="columnheader" scope="col" className={className}>
                {hidden ? <span className="sr-only">{label}</span> : label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">{children}</tbody>
      </table>
    </div>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <tr role="row">{children}</tr>;
}

interface CellProps {
  /** The name of the column, shown in front of the value when the cells are stacked */
  label?: string;
  /** Takes a line of its own when stacked: the subject, a form */
  wide?: boolean;
  className?: string;
  children: ReactNode;
}

export function Cell({ label, wide, className = "", children }: CellProps) {
  return (
    <td role="cell" data-label={label} className={`${wide ? "@max-3xl:basis-full" : ""} ${className}`}>
      {children}
    </td>
  );
}
