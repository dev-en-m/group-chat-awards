import { notFound } from "next/navigation";
import ParseTest from "./ParseTest";

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound(); // never on the live site
  return <ParseTest />;
}
