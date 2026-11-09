import { getInitialURL, useURL } from "expo-linking";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";

import { DataCardSkeleton } from "@/components/skeleton";
import { completeOAuthRedirect } from "@/lib/oauth";

export function OAuthCallback() {
  const router = useRouter();
  const url = useURL();

  useEffect(() => {
    let active = true;
    void (async () => {
      const current = url ?? (await getInitialURL());
      if (!active || !current) return;
      await completeOAuthRedirect(current);
      if (active) router.replace("/");
    })();
    return () => {
      active = false;
    };
  }, [router, url]);

  return (
    <View style={{ flex: 1, justifyContent: "center" }}>
      <DataCardSkeleton />
    </View>
  );
}
