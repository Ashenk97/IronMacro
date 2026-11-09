"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

export function GetStartedButton() {
  const [started, setStarted] = useState(false);

  return (
    <div className="flex flex-col items-start gap-3">
      <Button onClick={() => setStarted(true)}>Get started</Button>
      {started ? (
        <p className="text-sm text-muted-foreground">Shadcn button is wired up.</p>
      ) : null}
    </div>
  );
}
