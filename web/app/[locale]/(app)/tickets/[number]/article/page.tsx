import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DateTime } from "@/components/date-time";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SelectField, SubmitButton, TextField } from "@/components/form";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { api, type ArticleDraft, getMe } from "@/lib/api";
import { languageValues } from "@/lib/api-schema";
import { isTicketNumber } from "@/lib/form";
import { proposeArticle } from "../../actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("proposal"))("link") };
}

export default async function ProposeArticlePage({ params, searchParams }: PageProps<"/[locale]/tickets/[number]/article">) {
  const { number } = await params;
  const me = await getMe();
  if (!me.ok) return <FailureMessage failure={me.failure} />;
  if (!isTicketNumber(number) || me.data.role === "REQUESTER") notFound();
  const draft = await api<ArticleDraft>(`/api/tickets/${number}/article-draft`);
  if (!draft.ok && draft.failure === "notFound") notFound();
  if (!draft.ok) return <FailureMessage failure={draft.failure} />;

  const { title, answers, proposed } = draft.data;
  const chosen = (await searchParams).answer;
  const answer = answers.find(({ id }) => String(id) === chosen) ?? answers[0];
  const t = await getTranslations();
  const locale = await getLocale();
  return (
    <>
      <PageHeader
        title={t("proposal.link")}
        trail={[
          { href: "/tickets", label: t("tickets.title") },
          { href: `/tickets/${number}`, label: t("ticket.title", { number }) },
        ]}
        description={t("proposal.intro")}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,48rem)_20rem]">
        {/* The form stays, as it holds the outcome */}
        <ActionForm key={answer?.id} action={proposeArticle.bind(null, Number(number))} done={t("proposal.sent")} draft={`proposal${answer?.id ?? ""}`} active={!proposed} className="panel grid gap-4 p-5">
          <p className="text-sm text-muted">{t("proposal.check")}</p>
          <SelectField
            name="language"
            label={t("proposal.language")}
            value={locale}
            options={languageValues.map((value) => ({ value, label: t(`admin.languages.${value}`) }))}
          />
          <TextField name="title" label={t("proposal.title")} value={title} />
          <TextField name="body" label={t("proposal.body")} hint={t("articles.format")} rows={14} value={answer?.text} />
          <SubmitButton className="button w-fit">{t("proposal.submit")}</SubmitButton>
        </ActionForm>
        {proposed && <Notice>{t("proposal.waiting")}</Notice>}
        {!proposed && answers.length > 1 && (
          <Panel title={t("proposal.others")}>
            <ul className="grid gap-4">
              {answers
                .filter(({ id }) => id !== answer?.id)
                .map(({ id, text, at }) => (
                  <li key={id}>
                    <p className="text-sm text-muted">
                      <DateTime value={at} />
                    </p>
                    <p className="line-clamp-4 mb-2 [overflow-wrap:anywhere]" dir="auto">
                      {text}
                    </p>
                    <ButtonLink href={`/tickets/${number}/article?answer=${id}`}>{t("proposal.use")}</ButtonLink>
                  </li>
                ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}
