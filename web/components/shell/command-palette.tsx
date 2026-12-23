"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { type KeyboardEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { navigationIcons } from "@/components/main-navigation";
import { StatusBadge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { formatNumber, isolate } from "@/lib/format";
import type { NavigationLink } from "@/lib/navigation";
import { isShortcut, readTicketNumber, type TicketHit } from "@/lib/palette";
import { applyPreference, preferences } from "@/lib/preferences";
import { fold, matches } from "@/lib/text-search";

const languages = { fr: "Français", ar: "العربية", en: "English" };
const themeIcons = { system: "screen", light: "sun", dark: "moon" } as const;

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);
const never = () => () => {};

/** The way to every page and ticket by typing: the button in the top bar, and Ctrl+K. */
export function CommandPalette({ links }: { links: NavigationLink[] }) {
  const t = useTranslations("palette");
  const [open, setOpen] = useState<"palette" | "shortcuts">();
  const [pending, startTransition] = useTransition();
  // Unknown to the server, which leaves the keys out
  const mac = useSyncExternalStore<boolean | undefined>(never, isMac, () => undefined);
  const keys = mac ? "⌘" : t("ctrl");

  useEffect(() => {
    if (links.length === 0) return;
    function onKeyDown(event: globalThis.KeyboardEvent) {
      const wanted = isShortcut(event, "k", isMac()) ? "palette" : isShortcut(event, "/", isMac()) ? "shortcuts" : undefined;
      // Another dialog may hold something half written
      if (!wanted || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      setOpen(wanted);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [links]);

  if (links.length === 0) return null;
  return (
    <>
      {/* Without JavaScript it leads to the list, which has its own search */}
      <Link
        href="/tickets"
        prefetch={false}
        title={t("open")}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        onClick={(event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          setOpen("palette");
        }}
        className="button-quiet px-2.5 lg:w-72 lg:justify-start lg:bg-surface lg:shadow-panel"
      >
        <Icon name="search" />
        <span className="font-medium max-lg:sr-only">{t("open")}</span>
        {mac !== undefined && (
          <span aria-hidden="true" className="ms-auto max-lg:hidden pointer-coarse:hidden">
            <Key>{keys}</Key> <Key>K</Key>
          </span>
        )}
      </Link>
      {pending && <span data-pending hidden />}
      {open === "palette" && (
        <Palette links={links} startTransition={startTransition} onShortcuts={() => setOpen("shortcuts")} onClose={() => setOpen((now) => (now === "palette" ? undefined : now))} />
      )}
      {open === "shortcuts" && <Shortcuts keys={keys} onClose={() => setOpen(undefined)} />}
    </>
  );
}

function Key({ children }: { children: ReactNode }) {
  return (
    <kbd dir="ltr" className="inline-grid h-5 min-w-5 place-items-center rounded-xs bg-sunken px-1.5 font-sans text-xs font-medium text-muted shadow-panel">
      {children}
    </kbd>
  );
}

/** There only while it is open. The browser keeps the focus inside, and gives it back afterwards. */
function Modal({ label, onClose, className = "", children }: { label: string; onClose: () => void; className?: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Layout: its clean-up comes before the dialog leaves the page, and only a dialog that is closed gives the focus back
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      className={`dialog ${className}`}
    >
      {children}
    </dialog>
  );
}

function Shortcuts({ keys, onClose }: { keys: string; onClose: () => void }) {
  const t = useTranslations("palette");
  const rows: [string, string[]][] = [
    [t("open"), [keys, "K"]],
    [t("shortcuts"), [keys, "/"]],
    [t("keys.move"), ["↑", "↓"]],
    [t("keys.choose"), [t("enter")]],
    [t("keys.close"), [t("escape")]],
  ];
  return (
    <Modal label={t("shortcuts")} onClose={onClose}>
      <form method="dialog" className="flex items-center justify-between gap-4 px-5 pt-4">
        <h2 className="text-xl">{t("shortcuts")}</h2>
        <IconButton type="submit" icon="close" label={t("close")} className="-me-2" />
      </form>
      <dl className="px-5 pt-2 pb-4">
        {rows.map(([what, combination]) => (
          <div key={what} className="flex items-center justify-between gap-4 border-b border-line py-2.5 last:border-0">
            <dt>{what}</dt>
            <dd dir="ltr" className="flex gap-1">
              {combination.map((key) => (
                <Key key={key}>{key}</Key>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}

interface Option {
  key: string;
  icon: IconName;
  label: string;
  lead?: string;
  lang?: string;
  end?: ReactNode;
  run: () => void;
}

interface PaletteProps {
  links: NavigationLink[];
  startTransition: (action: () => void) => void;
  onShortcuts: () => void;
  onClose: () => void;
}

function Palette({ links, startTransition, onShortcuts, onClose }: PaletteProps) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const query = Object.fromEntries(useSearchParams());
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const wanted = text.trim();
  const number = readTicketNumber(text);
  const search = useTicketSearch(number ?? wanted, locale);

  const go = (href: string) => () => startTransition(() => router.push(href));
  const fits = ({ label }: Option) => matches(fold(label), wanted);
  const words = new URLSearchParams({ q: wanted });
  const pages = [...links.map(({ item, href }) => ({ item, href })), { item: "notifications" as const, href: "/notifications" }];
  const theme = document.documentElement.dataset.theme;
  const groups: { key: "tickets" | "pages" | "display"; options: Option[] }[] = [
    {
      key: "pages",
      options: pages
        .map(({ item, href }): Option => ({ key: href, icon: navigationIcons[item], label: t(`nav.${item}`), run: go(href) }))
        .filter(fits),
    },
    {
      key: "display",
      options: [
        ...preferences.theme
          .filter((value) => value !== theme)
          .map((value) => ({
            key: value,
            icon: themeIcons[value],
            label: t("palette.theme", { name: t(`ui.theme.${value}`) }),
            run: () => applyPreference("theme", value),
          })),
        ...routing.locales
          .filter((value) => value !== locale)
          .map((value) => ({
            key: value,
            icon: "book" as const,
            label: languages[value],
            lang: value,
            run: () => startTransition(() => router.replace({ pathname, query }, { locale: value })),
          })),
        { key: "shortcuts", icon: "help" as const, label: t("palette.shortcuts"), run: onShortcuts },
      ].filter(fits),
    },
    {
      key: "tickets",
      options: wanted
        ? [
            ...(number ? [{ key: "number", icon: "ticket" as const, label: t("palette.openTicket", { number }), run: go(`/tickets/${number}`) }] : []),
            {
              key: "all",
              icon: "search",
              label: t("palette.searchAll", { name: isolate(wanted) }),
              run: go(`/tickets?${words}`),
            },
            { key: "help", icon: "help", label: t("palette.searchHelp", { name: isolate(wanted) }), run: go(`/help?${words}`) },
            ...(search.tickets ?? []).map((ticket) => ({
              key: String(ticket.number),
              icon: "ticket" as const,
              lead: String(ticket.number),
              label: ticket.subject,
              end: <StatusBadge status={ticket.status} />,
              run: go(`/tickets/${ticket.number}`),
            })),
          ]
        : [],
    },
  ];
  // A number means a ticket; words may name a page. What arrives later comes last, so that nothing moves away under a finger.
  if (number) groups.reverse();
  const options = groups.flatMap(({ options }) => options);
  const current = Math.min(active, options.length - 1);

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [current]);

  function choose(option: Option | undefined) {
    if (!option) return;
    onClose();
    option.run();
  }
  function onKeyDown(event: KeyboardEvent) {
    // Enter and the arrows first belong to a word that is being composed
    if (event.nativeEvent.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) setActive((current + step + options.length) % options.length);
    else if (event.key === "Enter") choose(options[current]);
    else return;
    event.preventDefault();
  }

  const state =
    search.state === "failed"
      ? t("palette.failed")
      : search.state === "done"
        ? t("palette.found", { count: search.tickets!.length, n: formatNumber(search.tickets!.length, locale) })
        : "";
  let index = 0;
  return (
    <Modal label={t("palette.open")} onClose={onClose} className="mt-[10dvh]! w-[min(40rem,calc(100vw-2rem))]! overflow-hidden">
      <div className="flex items-center gap-2 border-b border-line ps-4 pe-2 focus-within:border-accent">
        <Icon name="search" className="size-5 text-muted" />
        <input
          type="text"
          role="combobox"
          aria-label={t("palette.label")}
          aria-expanded="true"
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={`${id}-${current}`}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          dir="auto"
          maxLength={100}
          placeholder={t("palette.label")}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          // The caret and the lit option show where one is
          className="h-14 min-w-0 grow bg-transparent text-lg text-ink outline-none placeholder:text-muted"
        />
        <IconButton icon="close" label={t("palette.close")} onClick={onClose} />
      </div>
      <div ref={list} id={id} role="listbox" aria-label={t("palette.results")} className="max-h-[min(26rem,55dvh)] overflow-y-auto p-2">
        {groups.map(
          ({ key, options }) =>
            options.length > 0 && (
              <div key={key} role="group" aria-labelledby={`${id}-${key}`} className="not-first:mt-2">
                <div id={`${id}-${key}`} role="presentation" className="px-2.5 py-1 text-sm text-muted">
                  {t(`palette.${key}`)}
                </div>
                {options.map((option) => {
                  const place = index++;
                  return (
                    <div
                      key={option.key}
                      id={`${id}-${place}`}
                      role="option"
                      aria-selected={place === current}
                      onPointerMove={() => setActive(place)}
                      onClick={() => choose(option)}
                      className="menu-item relative py-1.5 aria-selected:bg-accent-soft aria-selected:before:absolute aria-selected:before:inset-y-2 aria-selected:before:start-0 aria-selected:before:w-0.75 aria-selected:before:rounded-full aria-selected:before:bg-accent"
                    >
                      <Icon name={option.icon} className="size-4.5 text-muted" />
                      <span lang={option.lang} className="min-w-0 grow truncate">
                        {option.lead && <span className="text-muted">{option.lead} </span>}
                        <bdi>{option.label}</bdi>
                      </span>
                      {option.end}
                    </div>
                  );
                })}
              </div>
            ),
        )}
      </div>
      <p role="status" className={state ? "border-t border-line px-4 py-2 text-sm text-muted" : "sr-only"}>
        {state}
      </p>
    </Modal>
  );
}

const PAUSE_MS = 400;
/** One or two letters fit nearly every ticket, and the API only takes a certain number of searches. A number is enough. */
const SHORTEST = 3;

/** Asks the server once the typing pauses. An answer to an older text is never shown. */
function useTicketSearch(text: string, locale: string): { state: "none" | "waiting" | "done" | "failed"; tickets?: TicketHit[] } {
  const [answer, setAnswer] = useState<{ text: string; tickets?: TicketHit[] }>();
  const wanted = text.length >= SHORTEST || readTicketNumber(text) !== undefined;
  useEffect(() => {
    if (!wanted) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/${locale}/search?${new URLSearchParams({ q: text })}`, {
          signal: AbortSignal.any([stop.signal, AbortSignal.timeout(15_000)]),
        });
        if (!response.ok) throw new Error(String(response.status));
        setAnswer({ text, tickets: await response.json() });
      } catch {
        if (!stop.signal.aborted) setAnswer({ text });
      }
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [text, wanted, locale]);
  if (!wanted) return { state: "none" };
  if (answer?.text !== text) return { state: "waiting" };
  return answer.tickets ? { state: "done", tickets: answer.tickets } : { state: "failed" };
}
