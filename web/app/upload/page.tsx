import { headers } from "next/headers";
import { Suspense } from "react";
import { UploadFlow } from "@/components/upload/UploadFlow";
import { detectDevice } from "@/lib/device";

// The server reads the user agent, so the page already shows the right export steps when it arrives.
// Reading headers makes the page dynamic, so Next.js wants it inside <Suspense>.
export default function UploadPage({
  searchParams,
}: {
  searchParams: Promise<{ sample?: string }>;
}) {
  return (
    <Suspense fallback={<div className="bg" style={{ minHeight: "100dvh" }} />}>
      <Upload searchParams={searchParams} />
    </Suspense>
  );
}

async function Upload({
  searchParams,
}: {
  searchParams: Promise<{ sample?: string }>;
}) {
  const device = detectDevice((await headers()).get("user-agent") ?? "");
  const sample = (await searchParams).sample === "1";
  return <UploadFlow device={device} sample={sample} />;
}
