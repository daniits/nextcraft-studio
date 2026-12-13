import { redirect } from "next/navigation";

// The old Pipeline page now lives on the Overview.
export default function PipelinePage() {
  redirect("/dashboard");
}
