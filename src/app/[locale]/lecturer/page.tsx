import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { LecturerHome } from "@/components/features/lecturer-home";
import type { Locale } from "@/lib/api/types";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "lecturer.meta" });
  return { title: t("title"), description: t("description"), robots: { index: false, follow: false } };
}

export default async function LecturerHomePage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Suspense fallback={null}><LecturerHome locale={locale as Locale} /></Suspense>;
}
