import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountTypeRetry } from "@/app/_components/AccountTypeRetry";
import { AuthCardLayout } from "@/app/_components/AuthCardLayout";
import { PAGE_ROUTES } from "@/constants/routes";
import { choicePathFor, afterChoicePath, safeNext } from "@/lib/account/choice";
import { getViewer } from "@/utils/viewer";
import { AccountTypeForm } from "./AccountTypeForm";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Choose your account type — LikeHome" };

export default async function AccountTypePage({ searchParams }: PageProps<"/account-type">) {
  const next = safeNext((await searchParams).next);
  const viewer = await getViewer();

  if (viewer.role === "signed-out") redirect(`${PAGE_ROUTES.LOGIN}?next=${encodeURIComponent(choicePathFor(next))}`);
  if (viewer.role === "personal" || viewer.role === "business") redirect(afterChoicePath(next, viewer.role));

  return (
    <AuthCardLayout
      title="Make LikeHome yours."
      subtitle="Choose your account type."
      className={styles.card}
      contentClassName={styles.content}
    >
      {viewer.role === "unknown" ? <AccountTypeRetry /> : <AccountTypeForm next={next} />}
    </AuthCardLayout>
  );
}
