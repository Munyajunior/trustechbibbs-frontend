import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { LearningWorkspace } from "@/components/features/learning-workspace";
import type { Locale } from "@/lib/api/types";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "fr" ? "Espaces de cours" : "Learning spaces", robots: { index: false, follow: false } };
}

export default async function LecturerLearningPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <LearningWorkspace locale={locale as Locale} mode="lecturer" />;
}
