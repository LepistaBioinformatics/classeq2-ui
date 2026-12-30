import { Suspense } from "react";
import { Explorer } from "@/components/explorer/Explorer";

export default function Page() {
  return (
    <Suspense>
      <Explorer />
    </Suspense>
  );
}
