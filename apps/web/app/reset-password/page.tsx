import { documentTitle } from "@ironmacro/config";
import type { Metadata } from "next";

import { ResetPasswordForm } from "@/components/auth/auth-form";

export const metadata: Metadata = {
  title: documentTitle("Reset password"),
  description: "Email a password reset link.",
};

export default function ResetPasswordPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <ResetPasswordForm />
    </main>
  );
}
