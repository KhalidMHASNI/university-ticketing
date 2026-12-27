import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { CopyCommand } from "@/components/copy-command";
import { FailureMessage } from "@/components/failure-message";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { getMe } from "@/lib/api";
import { env, mcpUrl } from "@/lib/env";

// Each one is something the tools in docs/MCP.md can do for that role. An administrator's assistant is only an agent.
const requesterExamples = ["waiting", "follow", "open", "search"] as const;
const staffExamples = ["late", "reply", "assign", "note", "figures"] as const;
const facts = ["company", "sensitive", "consent", "admin", "check"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("assistant");
  return { title: t("title") };
}

export default async function AssistantPage() {
  const url = mcpUrl() ?? notFound();
  const me = await getMe();
  if (!me.ok) return <FailureMessage failure={me.failure} />;

  const t = await getTranslations("assistant");
  const examples = me.data.role === "REQUESTER" ? requesterExamples : staffExamples;
  const texts = { copy: t("copy"), copied: t("copied"), failed: t("copyFailed") };
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,48rem)_minmax(20rem,1fr)]">
        <div className="grid gap-6">
          <Panel title={t("ask")} description={t("askText")}>
            <ul className="grid list-disc gap-1.5 ps-6 marker:text-muted">
              {examples.map((example) => (
                <li key={example} className="ps-1">
                  {t(`examples.${example}`)}
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title={t("connect")} description={t("connectText")}>
            <ol className="grid list-decimal gap-4 ps-6 marker:text-muted">
              <li className="ps-1">{t("steps.open")}</li>
              <li className="ps-1">
                {t("steps.add")}
                <CopyCommand command={`claude mcp add --scope user --transport http --client-id assistant --callback-port 8765 tadkira ${url}`} texts={texts} />
              </li>
              <li className="ps-1">
                {t("steps.login")}
                <CopyCommand command="claude mcp login tadkira" texts={texts} />
              </li>
              <li className="ps-1">{t("steps.start")}</li>
            </ol>
            <p className="mt-4 text-sm text-muted">{t("again")}</p>
          </Panel>
        </div>
        <div className="grid gap-6">
          <Panel title={t("know")}>
            <ul className="grid list-disc gap-2 ps-6 marker:text-muted">
              {facts.map((fact) => (
                <li key={fact} className="ps-1">
                  {t(`facts.${fact}`)}
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title={t("disconnect")}>
            <p className="mb-3">{t("disconnectText")}</p>
            {/* Not a <Link>: the page is Keycloak's */}
            <a href={`${env("AUTH_KEYCLOAK_ISSUER")}/account/applications`} className="button-secondary">
              {t("account")}
            </a>
          </Panel>
        </div>
      </div>
    </>
  );
}
