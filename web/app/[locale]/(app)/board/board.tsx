"use client";

import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, memo, startTransition, useActionState, useCallback, useEffect, useOptimistic, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { PriorityBadge, StatusTrack } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Due } from "@/components/ui/due";
import { Icon } from "@/components/ui/icon";
import { LinkPending } from "@/components/ui/link-pending";
import { Menu } from "@/components/ui/menu";
import { Notice } from "@/components/ui/notice";
import { Toast } from "@/components/ui/toast";
import { Star } from "@/components/zellige";
import { Link } from "@/i18n/navigation";
import type { Status } from "@/lib/api";
import { applyMove, type Card, type Column, staffMoves } from "@/lib/board";
import { entityName } from "@/lib/entity-name";
import { emptyForm, keepingText } from "@/lib/form";
import { formatNumber } from "@/lib/format";
import { moveCard } from "./actions";

const lights: Record<Status, string> = {
  NEW: "text-new",
  IN_PROGRESS: "text-progress",
  WAITING: "text-waiting",
  RESOLVED: "text-resolved",
  CLOSED: "text-closed",
};

interface BoardProps {
  columns: Column[];
  /** The list of the tickets in each column */
  hrefs: Record<Status, string>;
}

export function Board({ columns, hrefs }: BoardProps) {
  const t = useTranslations();
  const locale = useLocale();
  // On the server the action itself, which is what makes the menus work without JavaScript
  const [outcome, send] = useActionState(typeof window === "undefined" ? moveCard : keepingText(moveCard), emptyForm);
  // A card moves at once. When the answer is no, the columns are those of the server again.
  const [shown, showMove] = useOptimistic(columns, applyMove);
  const [dragged, setDragged] = useState<Card>();
  const [over, setOver] = useState<Status>();
  const [closing, setClosing] = useState<Card>();
  const [closedToast, setClosedToast] = useState(0);
  const lastMoved = useRef<number>(undefined);

  const move = useCallback((card: Card, to: Status) => {
    const form = new FormData();
    form.set("number", String(card.number));
    form.set("version", String(card.version));
    form.set("status", to);
    lastMoved.current = card.number;
    startTransition(() => {
      showMove({ number: card.number, to });
      send(form);
    });
  }, [send, showMove]);
  const ask = useCallback((card: Card, to: Status) => (to === "CLOSED" ? setClosing(card) : move(card, to)), [move]);
  const endDrag = useCallback(() => {
    setDragged(undefined);
    setOver(undefined);
  }, []);

  // A card that changes column is a new element: whoever moved it with the keyboard stays on it
  useEffect(() => {
    if (lastMoved.current && document.activeElement === document.body) document.getElementById(`card-${lastMoved.current}`)?.focus();
  }, [shown]);

  const { attempt, failure, values } = outcome;
  const closeToast = useCallback(() => setClosedToast(attempt), [attempt]);
  const number = values.number ?? "";
  const outcomeText = failure
    ? t(`board.failures.${failure}`, { number })
    : outcome.done && t("board.moved", { number, to: t(`statuses.${values.status as Status}`) });

  return (
    <>
      {outcomeText && attempt !== closedToast && (
        <Toast key={attempt} tone={failure ? "danger" : "success"} onClose={closeToast}>
          {outcomeText}
        </Toast>
      )}
      {outcomeText && (
        <noscript>
          <Notice tone={failure ? "danger" : "success"} className="mb-4">
            {outcomeText}
          </Notice>
        </noscript>
      )}

      <div
        role="group"
        aria-label={t("board.columns")}
        // To scroll with the keyboard when there is no card to focus
        tabIndex={0}
        className="-mx-4 grid snap-x snap-mandatory scroll-px-4 auto-cols-[min(20rem,84%)] grid-flow-col gap-4 overflow-x-auto px-4 pt-1 pb-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:snap-none lg:auto-cols-[minmax(15.5rem,1fr)] lg:px-1"
      >
        {shown.map(({ status, cards, total }) => {
          const accepts = dragged !== undefined && staffMoves[dragged.status].includes(status);
          return (
            <section
              key={status}
              aria-labelledby={`column-${status}`}
              className="group/column relative flex min-w-0 snap-start flex-col"
              onDragOver={(event) => {
                if (!accepts) return;
                event.preventDefault();
                setOver(status);
              }}
              onDragLeave={(event) => event.currentTarget.contains(event.relatedTarget as Node | null) || setOver(undefined)}
              onDrop={(event) => {
                if (!accepts) return;
                event.preventDefault();
                // The card may be gone from its column before it can tell that the drag ended
                endDrag();
                ask(dragged, status);
              }}
            >
              {/* The line that a ticket travels: a stop per status */}
              <div aria-hidden="true" className="relative mb-2 h-4">
                <div className="tile-row absolute inset-y-0 start-5 -end-3 my-auto h-1.5 bg-control group-last/column:end-0" />
                <Star className={`absolute start-0 top-0 size-4 ${lights[status]}`} />
              </div>
              <div className="mb-3 flex items-center gap-2">
                <StatusTrack status={status} className={`h-1.5 w-5 ${lights[status]}`} />
                <h2 id={`column-${status}`} className="min-w-0 text-base">
                  {t(`statuses.${status}`)}
                </h2>
                <span className="ms-auto text-sm text-muted">{formatNumber(total, locale)}</span>
              </div>

              {cards.length === 0 ? (
                <p className="rounded-lg border border-dashed border-control px-4 py-6 text-center text-sm text-muted">{t("board.none")}</p>
              ) : (
                <ul className="-m-1 grid content-start gap-2.5 p-1 lg:max-h-[max(24rem,calc(100dvh-22rem))] lg:overflow-y-auto">
                  {cards.map((card) => (
                    <TicketCard
                      key={card.number}
                      card={card}
                      isDragged={dragged?.number === card.number}
                      send={send}
                      onMove={ask}
                      onDrag={setDragged}
                      onDragEnd={endDrag}
                    />
                  ))}
                </ul>
              )}
              {total > cards.length && (
                <p className="mt-3 flex flex-wrap gap-x-3 text-sm text-muted">
                  {t("board.shown", { n: formatNumber(cards.length, locale), total: formatNumber(total, locale) })}
                  <Link href={hrefs[status]} className="link">
                    {t("board.rest")}
                    <LinkPending />
                  </Link>
                </p>
              )}

              {/* Over the whole column, so that a card can be dropped anywhere in it */}
              {accepts && (
                <div
                  className={`pointer-events-none absolute -inset-x-1.5 top-13 bottom-0 rounded-lg border-2 border-accent bg-accent-soft p-4 text-center font-semibold text-ink ${over === status ? "" : "border-dashed"}`}
                >
                  {t(dragged.status === "RESOLVED" && status === "IN_PROGRESS" ? "ticket.reopen" : `moves.${status}`)}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {closing && (
        <ConfirmClose
          card={closing}
          onConfirm={() => move(closing, "CLOSED")}
          onClose={() => setClosing(undefined)}
        />
      )}
    </>
  );
}

interface TicketCardProps {
  card: Card;
  isDragged: boolean;
  send: (form: FormData) => void;
  onMove: (card: Card, to: Status) => void;
  onDrag: (card: Card) => void;
  onDragEnd: () => void;
}

/** Only the cards that change are drawn again: a move has to show at once on a slow PC too. */
const TicketCard = memo(function TicketCard({ card, isDragged, send, onMove, onDrag, onDragEnd }: TicketCardProps) {
  const t = useTranslations();
  const locale = useLocale();
  const moves = card.moving ? [] : staffMoves[card.status];
  const isOpen = card.status !== "RESOLVED" && card.status !== "CLOSED";
  return (
    <li
      draggable={moves.length > 0}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        // Firefox drags nothing without data
        event.dataTransfer.setData("text/plain", String(card.number));
        onDrag(card);
      }}
      onDragEnd={onDragEnd}
      aria-busy={card.moving}
      className={`panel min-w-0 p-3.5 transition-opacity ${moves.length > 0 ? "cursor-grab active:cursor-grabbing" : ""} ${isDragged ? "opacity-60" : ""}`}
    >
      <div className="flex items-center justify-between gap-2 text-sm text-muted">
        <span>{t("board.ticket", { number: String(card.number) })}</span>
        <PriorityBadge priority={card.priority} />
      </div>
      <Link
        id={`card-${card.number}`}
        href={`/tickets/${card.number}`}
        // A board has up to a hundred of them
        prefetch={false}
        draggable={false}
        className="mt-1 line-clamp-3 font-semibold wrap-anywhere hover:text-accent hover:underline"
      >
        <bdi>{card.subject}</bdi>
        <LinkPending />
      </Link>
      <p className="mt-1 truncate text-sm text-muted">
        <bdi>{entityName(card.entity, locale)}</bdi>
      </p>
      {isOpen && (
        <div className="mt-2.5 grid">
          <Due ticket={card} />
        </div>
      )}
      <div className="mt-2 flex min-h-9 items-center gap-2 text-sm">
        {card.assignee ? (
          <>
            <Avatar name={card.assignee.name} className="size-6 text-xs" />
            <bdi className="min-w-0 truncate">{card.assignee.name}</bdi>
          </>
        ) : (
          <span className="text-muted">{t("tickets.nobody")}</span>
        )}
        {card.moving && <span aria-hidden="true" className="ms-auto size-4 animate-spin rounded-full border-2 border-accent border-e-transparent" />}
        {moves.length > 0 && (
          <div className="ms-auto">
            <Menu
              label={t("board.move", { number: String(card.number) })}
              className="button-quiet -me-1.5 px-2"
              button={<Icon name="more" />}
            >
              <MoveForm card={card} moves={moves} send={send} onMove={onMove} />
            </Menu>
          </div>
        )}
      </div>
    </li>
  );
});

function MoveForm({ card, moves, send, onMove }: Pick<TicketCardProps, "card" | "send" | "onMove"> & { moves: Status[] }) {
  const t = useTranslations();
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { submitter } = event.nativeEvent as SubmitEvent;
    onMove(card, (submitter as HTMLButtonElement).value as Status);
  }
  return (
    <form action={send} onSubmit={handleSubmit}>
      <input type="hidden" name="number" value={card.number} />
      <input type="hidden" name="version" value={card.version} />
      {moves.map((status) => {
        const look = (
          <>
            <StatusTrack status={status} className={`h-1.5 w-5 ${lights[status]}`} />
            {t(card.status === "RESOLVED" && status === "IN_PROGRESS" ? "ticket.reopen" : `moves.${status}`)}
          </>
        );
        // Without JavaScript nothing can ask first, so the link leads to the page of the ticket, which does
        return status === "CLOSED" ? (
          <Link
            key={status}
            href={`/tickets/${card.number}`}
            prefetch={false}
            aria-haspopup="dialog"
            onClick={(event) => {
              event.preventDefault();
              onMove(card, status);
            }}
            className="menu-item"
          >
            {look}
          </Link>
        ) : (
          <button key={status} name="status" value={status} className="menu-item">
            {look}
          </button>
        );
      })}
    </form>
  );
}

function ConfirmClose({ card, onConfirm, onClose }: { card: Card; onConfirm: () => void; onClose: () => void }) {
  const t = useTranslations();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // Strict mode runs this twice
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="close-title"
      aria-describedby="close-text"
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      className="dialog"
    >
      <div className="p-5">
        <h2 id="close-title" className="text-xl">
          {t("board.closeTitle", { number: String(card.number) })}
        </h2>
        <p className="user-text mt-2">{card.subject}</p>
        <p id="close-text" className="mt-3 text-muted">
          {t("ticket.closeWarning")}
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button onClick={() => dialog.current?.close()}>{t("board.cancel")}</Button>
          <Button
            variant="danger"
            onClick={() => {
              dialog.current?.close();
              onConfirm();
            }}
          >
            {t("moves.CLOSED")}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
