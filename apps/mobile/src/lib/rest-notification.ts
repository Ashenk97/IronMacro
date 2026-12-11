import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

export const REST_CHANNEL_ID = "rest-timer";
export const REST_NOTIFICATION_ID = "rest-complete";
export const REST_NOTIFICATION_TITLE = "Rest complete";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Schedules the rest-complete alert for the seconds still on the timer. */
export async function scheduleRestNotification(seconds: number): Promise<void> {
  if (Platform.OS === "web" || !Number.isFinite(seconds) || seconds < 1) return;
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(REST_CHANNEL_ID, {
        name: "Rest timer",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const current = await Notifications.getPermissionsAsync();
    const allowed = current.granted || (await Notifications.requestPermissionsAsync()).granted;
    if (!allowed) return;
    await Notifications.cancelScheduledNotificationAsync(REST_NOTIFICATION_ID).catch(() => undefined);
    await Notifications.scheduleNotificationAsync({
      identifier: REST_NOTIFICATION_ID,
      content: {
        title: REST_NOTIFICATION_TITLE,
        body: "The rest timer is done.",
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.ceil(seconds),
        channelId: REST_CHANNEL_ID,
      },
    });
  } catch {
    // A development build created before expo-notifications was added has no native module yet.
  }
}

export async function cancelRestNotification(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await Notifications.cancelScheduledNotificationAsync(REST_NOTIFICATION_ID);
  } catch {
    // Nothing scheduled, or the native module is not in this binary.
  }
}
