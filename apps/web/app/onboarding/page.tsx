import { documentTitle } from "@ironmacro/config";
import type { Metadata } from "next";

import { DangerZone } from "@/components/account/danger-zone";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";

export const metadata: Metadata = {
  title: documentTitle("Onboarding"),
  description: "Set your baseline and daily macro targets.",
};

export default function OnboardingPage() {
  return (
    <main className="flex flex-1 flex-col items-center gap-8 px-6 py-16">
      <OnboardingWizard />
      <DangerZone />
    </main>
  );
}
