import { Suspense } from "react";
import { SharedView } from "@/components/share/SharedView";

export default function SharedPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return (
    <Suspense fallback={<div className="bg" style={{ minHeight: "100dvh" }} />}>
      <Shared params={params} />
    </Suspense>
  );
}

async function Shared({ params }: { params: Promise<{ code: string }> }) {
  return <SharedView code={(await params).code} />;
}
