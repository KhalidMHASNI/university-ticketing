"use server";

import { getLocale, getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { redirect } from "@/i18n/navigation";
import { api } from "@/lib/api";
import { categoryValues, newAnnouncementLevelValues, priorityValues, serviceIconValues } from "@/lib/api-schema";
import { type FormState, isTicketNumber, isUuid, readForm, rejected } from "@/lib/form";
import { formatNumber } from "@/lib/format";
import { fromMoroccanClock } from "@/lib/moroccan-time";
import { submit } from "@/lib/submit";

/** Creates an entity, or changes it when `id` is given. */
export async function saveEntity(id: string | null, previous: FormState, form: FormData): Promise<FormState> {
  const { values, errors, valid } = readForm(form, { nameFr: 150, nameAr: 150, nameEn: 150 });
  if (!valid) return incomplete(previous, form, errors, values);
  if (id === null) return submit(previous, values, "/api/entities", { method: "POST", body: values });
  if (!isUuid(id)) return rejected(previous);
  return change(`/api/entities/${id}`, previous, form, values, values);
}

export async function deleteEntity(id: string, previous: FormState): Promise<FormState> {
  if (!isUuid(id)) return rejected(previous);
  const state = await submit(previous, {}, `/api/entities/${id}`, { method: "DELETE" });
  if (state.failure !== "conflict") return state;
  return { ...state, message: (await getTranslations("entities"))("inUse") };
}

export async function setUserEntity(userId: string, previous: FormState, form: FormData): Promise<FormState> {
  const entityId = form.get("entityId");
  if (!isUuid(userId) || typeof entityId !== "string" || (entityId !== "" && !isUuid(entityId))) return rejected(previous);
  return submit(previous, { entityId }, `/api/users/${userId}/entity`, {
    method: "PUT",
    body: { entityId: entityId || null },
  });
}

export async function setUserActive(userId: string, active: boolean, previous: FormState): Promise<FormState> {
  if (!isUuid(userId)) return rejected(previous);
  return submit(previous, {}, `/api/users/${userId}/active`, { method: "PUT", body: { active: active === true } });
}

export async function saveTemplate(id: string | null, previous: FormState, form: FormData): Promise<FormState> {
  const { values, errors, valid } = readForm(form, { title: 100, body: 5000 });
  if (!valid) return incomplete(previous, form, errors, values);
  return save("templates", id, previous, form, values, values);
}

export async function saveAnnouncement(id: string | null, previous: FormState, form: FormData): Promise<FormState> {
  const read = readForm(form, { level: newAnnouncementLevelValues, textFr: 500, textAr: 500, textEn: 500, startsAt: 16 });
  const values = { ...read.values, endsAt: String(form.get("endsAt") ?? "").trim(), mainNumber: String(form.get("mainNumber") ?? "").trim() };
  const errors: FormState["errors"] = read.errors;

  const t = await getTranslations("announcements");
  const startsAt = fromMoroccanClock(values.startsAt);
  const endsAt = values.endsAt === "" ? null : fromMoroccanClock(values.endsAt);
  if (!startsAt && !errors.startsAt) errors.startsAt = { text: t("invalidDate") };
  if (values.endsAt !== "" && !endsAt) errors.endsAt = { text: t("invalidDate") };
  else if (startsAt && endsAt && endsAt <= startsAt) errors.endsAt = { text: t("endBeforeStart") };

  if (values.mainNumber !== "" && !isTicketNumber(values.mainNumber)) errors.mainNumber = { text: t("invalidMain") };

  if (Object.keys(errors).length > 0) return incomplete(previous, form, errors, values);
  const mainNumber = values.mainNumber === "" ? null : Number(values.mainNumber);
  const state = await save("announcements", id, previous, form, values, { ...values, startsAt, endsAt, mainNumber });
  // The rest was checked above
  return state.failure === "invalid" && mainNumber !== null ? { ...state, failure: undefined, errors: { mainNumber: { text: t("invalidMain") } } } : state;
}

/** `proposal` is what a new article is made from. */
export async function saveArticle(id: string | null, proposal: string | null, previous: FormState, form: FormData): Promise<FormState> {
  const { values, errors, valid } = readForm(form, {
    category: categoryValues,
    titleFr: 150,
    titleAr: 150,
    titleEn: 150,
    bodyFr: 10_000,
    bodyAr: 10_000,
    bodyEn: 10_000,
  });
  if (!valid) return incomplete(previous, form, errors, values);
  // The button that was used
  const published = form.get("published");
  if (published !== "true" && published !== "false") return rejected(previous);
  const body = { ...values, published: published === "true" };
  if (proposal === null) return save("articles", id, previous, form, values, body);
  if (!isUuid(proposal)) return rejected(previous);
  return leave("articles", "created", previous, values, await api(`/api/articles?proposal=${proposal}`, { method: "POST", body }));
}

export async function saveService(id: string | null, previous: FormState, form: FormData): Promise<FormState> {
  const read = readForm(form, {
    icon: serviceIconValues,
    category: categoryValues,
    priority: priorityValues,
    position: 4,
    nameFr: 100,
    nameAr: 100,
    nameEn: 100,
    descriptionFr: 300,
    descriptionAr: 300,
    descriptionEn: 300,
    hintFr: 1000,
    hintAr: 1000,
    hintEn: 1000,
  });
  const { values } = read;
  const errors: FormState["errors"] = read.errors;
  const position = Number(values.position);
  if (!/^\d{1,4}$/.test(values.position) || position > 1000) {
    const t = await getTranslations("services");
    errors.position = { text: t("positionRange", { n: "1000" }) };
  }
  // An agent asks for a point and the requester reads it in another language
  const lines = (text: string) => text.split("\n").filter((line) => line.trim()).length;
  for (const name of ["hintAr", "hintEn"] as const) {
    if (!errors.hintFr && !errors[name] && lines(values[name]) !== lines(values.hintFr)) {
      const t = await getTranslations("services");
      errors[name] = { text: t("hintLines", { count: lines(values.hintFr), n: String(lines(values.hintFr)) }) };
    }
  }
  if (Object.keys(errors).length > 0) return incomplete(previous, form, errors, values);
  // The button that was used
  const active = form.get("active");
  if (active !== "true" && active !== "false") return rejected(previous);
  return save("services", id, previous, form, values, { ...values, position, active: active === "true" });
}

export async function deleteTemplate(id: string, previous: FormState): Promise<FormState> {
  return remove("templates", id, previous);
}

export async function deleteAnnouncement(id: string, previous: FormState): Promise<FormState> {
  return remove("announcements", id, previous);
}

export async function deleteArticle(id: string, previous: FormState): Promise<FormState> {
  return remove("articles", id, previous);
}

export async function refuseProposal(id: string, previous: FormState): Promise<FormState> {
  if (!isUuid(id)) return rejected(previous);
  return submit(previous, {}, `/api/article-proposals/${id}`, { method: "DELETE" });
}

export async function settleSearch(id: string, previous: FormState): Promise<FormState> {
  if (!isUuid(id)) return rejected(previous);
  return submit(previous, {}, `/api/missed-searches/${id}`, { method: "DELETE" });
}

/** Null stands for nobody, in the list as "none". The tickets are the fields "ticket-12" that are ticked. */
export async function moveTickets(from: string | null, previous: FormState, form: FormData): Promise<FormState> {
  const attempt = previous.attempt + 1;
  const values = Object.fromEntries([...form].map(([name, value]) => [name, String(value)]));
  const numbers = Object.keys(values).flatMap((name) => (/^ticket-[1-9]\d{0,14}$/.test(name) ? [Number(name.slice(7))] : []));
  const to = values.to ?? "";
  if ((from !== null && !isUuid(from)) || (to !== "" && to !== "none" && !isUuid(to))) return rejected(previous);
  if (to === "") return { attempt, errors: { to: { key: "required" } }, values };
  const t = await getTranslations("workload");
  if (numbers.length === 0) return { attempt, failure: "invalid", message: t("noneTicked"), errors: {}, values };

  const result = await api<{ count: number }>("/api/workload/moves", { method: "POST", body: { from, to: to === "none" ? null : to, numbers } });
  if (!result.ok) return { attempt, failure: result.failure, errors: {}, values };
  refresh();
  const { count } = result.data;
  if (count === numbers.length) return { attempt, done: true, errors: {}, values: {} };
  const n = formatNumber(numbers.length - count, await getLocale());
  return { attempt, failure: "conflict", message: t("someLeft", { count: numbers.length - count, n }), errors: {}, values };
}

const MAX_HOURS = 2000;

export async function saveSla(previous: FormState, form: FormData): Promise<FormState> {
  const values: FormState["values"] = {};
  const errors: FormState["errors"] = {};
  const hours: Record<string, number> = {};
  const t = await getTranslations("sla");
  for (const priority of priorityValues) {
    const value = (values[priority] = String(form.get(priority) ?? "").trim());
    hours[priority] = Number(value);
    if (!/^\d{1,4}$/.test(value) || hours[priority] < 1 || hours[priority] > MAX_HOURS) {
      errors[priority] = { text: t("range", { n: String(MAX_HOURS) }) };
    }
  }
  if (Object.keys(errors).length > 0) return incomplete(previous, form, errors, values);
  return change("/api/settings/sla", previous, form, values, hours);
}

const followUpDays = { remindAfterDays: [1, 30], closeAfterDays: [3, 60] } as const;

/** An empty field switches it off. */
export async function saveFollowUp(previous: FormState, form: FormData): Promise<FormState> {
  const values: FormState["values"] = {};
  const errors: FormState["errors"] = {};
  const days: Record<string, number | null> = {};
  const t = await getTranslations("followUp");
  for (const [name, [min, max]] of Object.entries(followUpDays)) {
    const value = (values[name] = String(form.get(name) ?? "").trim());
    days[name] = value === "" ? null : Number(value);
    if (value !== "" && (!/^\d{1,2}$/.test(value) || Number(value) < min || Number(value) > max)) {
      errors[name] = { text: t("range", { from: String(min), to: String(max) }) };
    }
  }
  if (Object.keys(errors).length > 0) return incomplete(previous, form, errors, values);
  return change("/api/settings/follow-up", previous, form, values, days);
}

type Kind = "templates" | "announcements" | "articles" | "services";

/** Something new ends on the list, a change stays on its page. */
async function save(
  kind: Kind,
  id: string | null,
  previous: FormState,
  form: FormData,
  values: FormState["values"],
  body: object,
): Promise<FormState> {
  if (id === null) return leave(kind, "created", previous, values, await api(`/api/${kind}`, { method: "POST", body }));
  if (!isUuid(id)) return rejected(previous);
  return change(`/api/${kind}/${id}`, previous, form, values, body);
}

/** Refused when somebody else changed it since the page was read. */
async function change(
  path: string,
  previous: FormState,
  form: FormData,
  values: FormState["values"],
  body: object,
): Promise<FormState> {
  const version = String(form.get("version"));
  if (!/^\d{1,9}$/.test(version)) return rejected(previous);
  const state = await submit(previous, { ...values, version }, path, { method: "PUT", body: { ...body, version: Number(version) } });
  if (state.failure !== "conflict") return state;
  const t = await getTranslations("admin");
  return { ...state, message: t("conflict") };
}

/** With the version that the fields were filled from: without JavaScript the page is built again, with a newer one. */
function incomplete(previous: FormState, form: FormData, errors: FormState["errors"], values: FormState["values"]): FormState {
  const version = form.get("version");
  return { attempt: previous.attempt + 1, errors, values: version === null ? values : { ...values, version: String(version) } };
}

async function remove(kind: Kind, id: string, previous: FormState): Promise<FormState> {
  if (!isUuid(id)) return rejected(previous);
  return leave(kind, "deleted", previous, {}, await api(`/api/${kind}/${id}`, { method: "DELETE" }));
}

async function leave(
  kind: Kind,
  outcome: "created" | "deleted",
  previous: FormState,
  values: FormState["values"],
  result: Awaited<ReturnType<typeof api>>,
): Promise<FormState> {
  if (!result.ok) return { attempt: previous.attempt + 1, failure: result.failure, errors: {}, values };
  // The announcements above the page belong to the layout, which a redirect alone would leave as it is
  refresh();
  return redirect({ href: `/admin/${kind}?done=${outcome}`, locale: await getLocale() });
}
