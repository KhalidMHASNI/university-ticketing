"use client";

import { useTranslations } from "next-intl";
import { type ChangeEvent, type ReactNode, useState } from "react";
import { SelectField, TextField, useField } from "@/components/form";
import { ServiceIcon } from "@/components/service-icon";
import type { Category } from "@/lib/api";
import { categoryValues, priorityValues } from "@/lib/api-schema";
import { type LocalService, NO_SERVICE } from "@/lib/services";

interface ServiceFieldsProps {
  /** Empty when they cannot be had: a ticket can be opened all the same */
  services: LocalService[];
  /** The one in the address */
  serviceId?: string;
  category?: Category;
  /** The field for the subject */
  children: ReactNode;
}

/**
 * The service and what follows from it. It is a field and not a link to the tiles, because leaving the page would lose what
 * was typed. Without JavaScript the chosen one is sent, only the category and the points to mention do not follow.
 */
export function ServiceFields({ services, serviceId = "", category, children }: ServiceFieldsProps) {
  const t = useTranslations();
  const { typed } = useField("serviceId");
  const [picked, setPicked] = useState<string>();
  const find = (wanted: string) => services.find(({ id }) => id === wanted);
  const service = find(picked ?? typed ?? serviceId);
  const first = find(serviceId);

  function change({ target }: ChangeEvent<HTMLElement>) {
    const { value, form } = target as HTMLElement as HTMLSelectElement;
    setPicked(value);
    // For a reload or a copied address. Not through the router, which would ask the server, and leave the page when offline.
    // Whose ticket it is stays there, for an agent.
    const requesterId = new URLSearchParams(location.search).get("for");
    history.replaceState(null, "", `?${new URLSearchParams({ ...(requesterId && { for: requesterId }), service: value || NO_SERVICE })}`);
    const next = find(value);
    if (!next) return;
    // Straight into the field: after a problem it starts from what was sent, whatever the props say
    (form!.elements.namedItem("priority") as HTMLSelectElement).value = next.priority;
  }

  return (
    <>
      {services.length > 0 && (
        <div className="flex items-start gap-4" onChange={change}>
          <ServiceIcon icon={service?.icon ?? "OTHER"} />
          <div className="min-w-0 grow">
            <SelectField
              name="serviceId"
              label={t("serviceChoice.service")}
              value={serviceId}
              options={[{ value: "", label: t("serviceChoice.other") }, ...services.map(({ id, name }) => ({ value: id, label: name }))]}
            />
            <p className="mt-1.5 text-sm text-muted">{service?.description ?? t("serviceChoice.otherText")}</p>
          </div>
        </div>
      )}
      {children}
      <div className="grid gap-5">
        {/* A service has its category already */}
        {service ? (
          <input type="hidden" name="category" value={service.category} />
        ) : (
          <SelectField
            name="category"
            label={t("tickets.category")}
            required
            value={category}
            options={[
              { value: "", label: t("newTicket.choose") },
              ...categoryValues.map((value) => ({ value, label: t(`categories.${value}`) })),
            ]}
          />
        )}
        <SelectField
          name="priority"
          label={t("tickets.priority")}
          required
          value={first?.priority ?? "NORMAL"}
          options={priorityValues.map((value) => ({ value, label: t("newTicket.priority", { name: t(`priorities.${value}`), meaning: t(`newTicket.priorities.${value}`) }) }))}
        />
      </div>
      <div className={`grid gap-5 ${service ? "lg:grid-cols-[minmax(0,1fr)_18rem]" : ""}`}>
        {/* Before the field for those who listen, beside it on a wide screen. Always there, so that a change is read out. */}
        <div role="status" className="self-start rounded-md bg-sunken p-4 empty:hidden lg:order-last">
          {service && (
            <>
              <h2 className="text-sm">{t("serviceChoice.hint")}</h2>
              <ul className="mt-1.5 grid list-disc gap-1.5 ps-5 text-sm marker:text-muted">
                {service.hint.map((point, index) => (
                  <li key={index} className="[overflow-wrap:anywhere]">
                    {point}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <TextField name="description" label={t("newTicket.description")} hint={t("newTicket.descriptionHint")} rows={6} />
      </div>
    </>
  );
}
