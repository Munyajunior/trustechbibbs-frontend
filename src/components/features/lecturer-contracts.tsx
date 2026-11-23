"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/client";
import { listMyContracts, type LecturerContractDetail } from "@/lib/api/hr";
import type { Locale } from "@/lib/api/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import { handlePasswordChangeRequired } from "@/lib/password-change";
import { useAuthStore } from "@/stores/auth-store";

export function LecturerContracts({ locale }: { locale: Locale }) {
  const t = useTranslations("lecturer");
  const token = useAuthStore((state) => state.accessToken);
  const [contracts, setContracts] = useState<LecturerContractDetail[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const tRef = useRef(t);
  useEffect(() => { tRef.current = t; });

  useEffect(() => {
    if (!token) return;
    let active = true;
    listMyContracts(token, locale)
      .then((result) => { if (active) { setContracts(result); setError(null); } })
      .catch((caught) => { if (active && !handlePasswordChangeRequired(caught)) setError(caught instanceof ApiError ? caught.localizedMessage(locale) : tRef.current("contracts.loadError")); });
    return () => { active = false; };
  }, [token, locale, attempt]);

  const money = (amount: number) => formatCurrency(amount, "XAF", locale);

  return (
    <section className="mx-auto max-w-3xl" aria-labelledby="lecturer-contracts-title">
      <h1 id="lecturer-contracts-title" className="font-display text-2xl font-semibold text-gray-900">{t("contracts.title")}</h1>
      <p className="mt-2 text-sm text-gray-600">{t("contracts.intro")}</p>
      {error && (
        <div role="alert" className="mt-4 rounded-xl bg-error-light p-4 text-error">
          <p>{error}</p>
          <Button type="button" variant="outline" className="mt-3" onClick={() => { setError(null); setAttempt((n) => n + 1); }}>{t("common.retry")}</Button>
        </div>
      )}
      {!contracts && !error && <p className="mt-4 text-gray-600" role="status">{t("common.loading")}</p>}
      {contracts && contracts.length === 0 && <p className="mt-4 text-gray-600">{t("contracts.empty")}</p>}
      {contracts && contracts.length > 0 && (
        <ul className="mt-4 space-y-4">
          {contracts.map((contract) => (
            <li key={contract.id} className="rounded-xl border border-gray-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-gray-900">{t("contracts.contractNumber", { number: contract.contract_number })}</h2>
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700">{t(`contracts.status.${contract.status}`)}</span>
              </div>
              <p className="mt-1 text-sm text-gray-600">
                {[
                  t(`contracts.basis.${contract.pay_basis}`),
                  contract.per_course_payment ? t(`contracts.payment.${contract.per_course_payment}`) : null,
                  contract.signed_on ? t("contracts.signedOn", { date: formatDate(contract.signed_on, locale) }) : t("contracts.notSigned"),
                ].filter(Boolean).join(" · ")}
              </p>
              {contract.pay_basis === "PER_HOUR" && (
                <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-800">
                  {contract.rate_cm != null && <li>{t("contracts.rateCm", { amount: money(contract.rate_cm) })}</li>}
                  {contract.rate_td != null && <li>{t("contracts.rateTd", { amount: money(contract.rate_td) })}</li>}
                  {contract.rate_tp != null && <li>{t("contracts.rateTp", { amount: money(contract.rate_tp) })}</li>}
                </ul>
              )}
              <h3 className="mt-4 text-sm font-semibold uppercase tracking-wide text-primary">{t("contracts.lines")}</h3>
              {contract.lines.length === 0 ? <p className="mt-2 text-sm text-gray-600">{t("contracts.noLines")}</p> : (
                <ul className="mt-2 space-y-2">
                  {contract.lines.map((line) => (
                    <li key={line.id} className="text-sm font-medium text-gray-900">
                      {[
                        `${line.course_code} · ${locale === "fr" ? line.course_name_fr || line.course_name_en : line.course_name_en}`,
                        line.section_code,
                        t("contracts.plannedHours", { hours: String(Number(line.planned_hours)) }),
                        line.course_amount != null ? t("contracts.courseAmount", { amount: money(line.course_amount) }) : null,
                        line.completed_at ? t("contracts.completed") : null,
                      ].filter(Boolean).join(" · ")}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
