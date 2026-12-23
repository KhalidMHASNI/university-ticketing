import { useTranslations } from "next-intl";
import { ActionForm, FormDetails, SubmitButton } from "@/components/form";
import { Dialog } from "@/components/ui/dialog";
import type { FormAction } from "@/lib/form";

/** Asks before it deletes: in a dialog, or without JavaScript in a part that unfolds, as not every browser opens a dialog then. */
export function DeleteForm({ action, title, text }: { action: FormAction; title: string; text: string }) {
  const t = useTranslations("admin");
  const question = (
    <>
      <p className="mb-5 max-w-[60ch] text-muted">{text}</p>
      <SubmitButton className="button-danger">{t("deleteForGood")}</SubmitButton>
    </>
  );
  return (
    <>
      <Dialog trigger={t("delete")} icon="trash" triggerClassName="button-secondary text-danger noscript:hidden" title={title}>
        <ActionForm action={action}>{question}</ActionForm>
      </Dialog>
      <ActionForm action={action} className="hidden max-w-sm noscript:block">
        <FormDetails summary={title} className="text-danger">
          {question}
        </FormDetails>
      </ActionForm>
    </>
  );
}
