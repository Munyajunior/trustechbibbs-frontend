import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { LibraryWorkspace } from "@/components/features/library-workspace";
import type { Locale } from "@/lib/api/types";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === "fr" ? "Bibliothèque étudiante" : "Student library",
    robots: { index: false, follow: false },
  };
}

export default async function StudentLibraryPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <LibraryWorkspace locale={locale as Locale} staff={false} />;
}
