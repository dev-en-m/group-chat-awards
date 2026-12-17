import { Suspense } from "react";
import { ReportView } from "@/components/report/ReportView";

// The id is only known when someone opens the address, so Next.js wants it inside <Suspense>.
export default function ReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="bg" style={{ minHeight: "100dvh" }} />}>
      <Report params={params} />
    </Suspense>
  );
}

async function Report({ params }: { params: Promise<{ id: string }> }) {
  return <ReportView id={(await params).id} />;
}
