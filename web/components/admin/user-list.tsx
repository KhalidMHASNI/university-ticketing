"use client";

import { useLocale, useTranslations } from "next-intl";
import { type ComponentProps, type ReactNode, useState } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { Table } from "@/components/ui/table";
import { formatNumber } from "@/lib/format";
import { matches } from "@/lib/text-search";

interface UserListProps {
  columns: ComponentProps<typeof Table>["columns"];
  /** `text` is what the search looks in, folded; `waiting` somebody who still needs an entity */
  users: { id: string; text: string; waiting: boolean; cells: ReactNode }[];
}

/** The table of users, searched while typing. Without JavaScript it is the whole table. */
export function UserList({ columns, users }: UserListProps) {
  const t = useTranslations("users");
  const locale = useLocale();
  const [query, setQuery] = useState("");
  // Who was waiting when the filter was chosen: a row must not vanish with the message that it was saved
  const [only, setOnly] = useState<string[]>();
  const waiting = users.filter((user) => user.waiting).map(({ id }) => id);
  const shown = new Set(users.filter(({ id, text }) => (!only || only.includes(id)) && matches(text, query)).map(({ id }) => id));
  const n = (count: number) => ({ count, n: formatNumber(count, locale) });
  return (
    <>
      {waiting.length > 0 && (
        <Notice tone="warning" className="mb-4">
          {t("waiting", n(waiting.length))}
        </Notice>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-3 noscript:hidden">
        <Input
          label={t("search")}
          labelHidden
          placeholder={t("search")}
          icon="search"
          type="search"
          onChange={(event) => setQuery(event.target.value)}
          className="w-full sm:w-96"
        />
        <div role="group" aria-label={t("show")} className="segmented">
          <button type="button" aria-pressed={!only} onClick={() => setOnly(undefined)}>
            {t("all")}
            <span className="font-normal text-muted">{formatNumber(users.length, locale)}</span>
          </button>
          <button type="button" aria-pressed={Boolean(only)} onClick={() => setOnly(waiting)}>
            {t("toAttach")}
            <span className="font-normal text-muted">{formatNumber(waiting.length, locale)}</span>
          </button>
        </div>
        <p role="status" className="text-sm text-muted">
          {t("count", n(shown.size))}
        </p>
      </div>
      <Panel flush>
        <Table columns={columns}>
          {users.map(({ id, cells }) => (
            // Hidden and not taken out: a choice that is not saved yet survives a search
            <tr key={id} role="row" hidden={!shown.has(id)}>
              {cells}
            </tr>
          ))}
        </Table>
        {shown.size === 0 && <EmptyState icon="users" title={t("count", n(0))} />}
      </Panel>
    </>
  );
}
