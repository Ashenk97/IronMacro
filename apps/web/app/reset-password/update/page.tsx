import type { Metadata } from "next";

import { UpdatePasswordForm } from "@/components/auth/auth-form";

export const metadata: Metadata = {
  title: "New password · IronMacro",
  description: "Choose a new IronMacro password.",
};

export default function UpdatePasswordPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <UpdatePasswordForm />
    </main>
  );
}
