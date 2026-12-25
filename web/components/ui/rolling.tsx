/** A figure on wheels: they turn at the entrance of a page and when the figure changes. Read aloud as the figure. */
export function Rolling({ children }: { children: string }) {
  const signs = [...children];
  return (
    <>
      <span className="sr-only">{children}</span>
      <span aria-hidden="true" dir="ltr" className="inline-flex leading-none">
        {signs.map((sign, index) =>
          /\d/.test(sign) ? (
            // Counted from the end, so that the units stay the units
            <span key={signs.length - index} className="wheel">
              <span data-digit={sign}>{"0\n1\n2\n3\n4\n5\n6\n7\n8\n9"}</span>
            </span>
          ) : (
            <span key={signs.length - index}>{sign}</span>
          ),
        )}
      </span>
    </>
  );
}
