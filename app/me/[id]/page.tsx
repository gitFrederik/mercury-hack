import { Suspense } from "react";
import MeView from "@/components/MeView";

export default function Page() {
  return (
    <Suspense fallback={<main className="bg-aurora flex-1" />}>
      <MeView />
    </Suspense>
  );
}
