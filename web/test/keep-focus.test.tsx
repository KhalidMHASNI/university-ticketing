// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { KeepFocus } from "@/components/shell/keep-focus";

const { page } = vi.hoisted(() => ({ page: { path: "/fr/tickets", search: "" } }));
vi.mock("next/navigation", () => ({ usePathname: () => page.path, useSearchParams: () => new URLSearchParams(page.search) }));

let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

async function open(path: string, search: string, content: React.ReactNode) {
  Object.assign(page, { path, search });
  await act(async () =>
    root.render(
      <>
        <button>Menu</button>
        <KeepFocus />
        <main id="content" key={path + search}>
          {content}
        </main>
      </>,
    ),
  );
}
const focused = () => document.activeElement?.textContent;
const list = (
  <>
    <h1>Tickets</h1>
    <p id="results">20 tickets</p>
    <a href="#one">One</a>
  </>
);

test("the focus goes on in the new page, unless it is on something that stayed", async () => {
  await open("/fr/tickets", "status=NEW", list);
  // The first page: the browser starts at the top, where the skip link is
  expect(document.activeElement).toBe(document.body);
  document.querySelector("a")!.focus();
  await open("/fr/tickets/1", "", <h1>Ticket 1</h1>);
  expect(focused()).toBe("Ticket 1");
  await open("/fr/tickets", "status=NEW", list);
  expect(focused()).toBe("20 tickets");
  await open("/fr/tickets", "", list);
  expect(focused()).toBe("20 tickets");

  document.querySelector("button")!.focus();
  await open("/fr/tickets/1", "", <h1>Ticket 1</h1>);
  expect(focused()).toBe("Menu");
});
