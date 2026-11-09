import * as Network from "expo-network";

import { deviceIsOnline } from "@/lib/workout-sync/status";

export function deviceIsOnlineNow(): Promise<boolean> {
  return Network.getNetworkStateAsync().then((state) => deviceIsOnline(state));
}
