import type { Metadata } from "next";

import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";

export const metadata: Metadata = {
  title: "Onboarding · IronMacro",
  description: "Set your baseline and daily macro targets.",
};

export default function OnboardingPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <OnboardingWizard />
    </main>
  );
}
