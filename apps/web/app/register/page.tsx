import { brand, documentTitle } from "@ironmacro/config";
import type { Metadata } from "next";

import { RegisterForm } from "@/components/auth/auth-form";

export const metadata: Metadata = {
  title: documentTitle("Create account"),
  description: `Create an ${brand.name} account.`,
};

export default function RegisterPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <RegisterForm />
    </main>
  );
}
