const SERIAL = /^[A-Za-z0-9._:-]+$/;

export function assertAndroidTarget(target: string): void {
  if (target !== "android") {
    throw new Error(`IronMacro device tests run on Android. Refusing target "${target}".`);
  }
}

export function assertSerial(serial: string): string {
  if (!SERIAL.test(serial)) throw new Error(`Refusing adb serial "${serial}".`);
  return serial;
}

/** adb logcat arguments. A serial is inserted as `-s` and rejected when it is not a device id. */
export function logcatCommand(serial?: string): string[] {
  const prefix = serial == null || serial === "" ? [] : ["-s", assertSerial(serial)];
  return [...prefix, "logcat", "-d", "-t", "400", "-v", "threadtime"];
}
