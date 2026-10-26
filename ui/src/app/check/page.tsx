import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckNewsScreen } from "@/components/check/CheckNewsScreen";

export const metadata: Metadata = {
  title: "Проверить новость — Альфа-Бизнес",
};

export default function CheckPage() {
  return (
    <Suspense fallback={null}>
      <CheckNewsScreen />
    </Suspense>
  );
}
