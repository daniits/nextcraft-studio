import type { Metadata } from "next";
import RegisterForm from "@/components/admin/RegisterForm";

export const metadata: Metadata = {
  title: "Create your studio | Studio Admin",
  robots: { index: false, follow: false },
};

export default function RegisterPage() {
  return <RegisterForm />;
}
