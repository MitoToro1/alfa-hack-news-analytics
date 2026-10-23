import { Suspense } from "react";
import { CheckNewsScreen } from "@/components/check/CheckNewsScreen";

export default function CheckPage() {
  return (
    <Suspense fallback={null}>
      <CheckNewsScreen />
    </Suspense>
  );
}
