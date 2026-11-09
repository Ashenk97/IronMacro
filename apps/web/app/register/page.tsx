import type { Metadata } from "next";

import { RegisterForm } from "@/components/auth/auth-form";

export const metadata: Metadata = {
  title: "Create account · IronMacro",
  description: "Create an IronMacro account.",
};

export default function RegisterPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <RegisterForm />
    </main>
  );
}
