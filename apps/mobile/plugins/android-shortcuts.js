const fs = require("node:fs");
const path = require("node:path");

const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

const CANVAS = "#000000";
const ACCENT = "#3B82F6";

const ICONS = {
  "log-workout-set": {
    name: "shortcut_set",
    foreground: barbell(),
    monochrome: barbell(),
  },
  "scan-food-barcode": {
    name: "shortcut_barcode",
    foreground: barcode(),
    monochrome: barcode(),
  },
  "daily-supplements": {
    name: "shortcut_supplements",
    foreground: capsule(),
    monochrome: capsule(),
  },
};

function withAndroidShortcuts(config, props = {}) {
  const shortcuts = normalizeShortcuts(props.shortcuts);
  config = withDangerousMod(config, [
    "android",
    async (mod) => {
      const res = path.join(mod.modRequest.platformProjectRoot, "app/src/main/res");
      writeShortcutResources(res, shortcuts);
      return mod;
    },
  ]);
  return withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    const meta = app["meta-data"] ?? [];
    const name = "android.app.shortcuts";
    const existing = meta.find((item) => item.$["android:name"] === name);
    if (existing) existing.$["android:resource"] = "@xml/shortcuts";
    else meta.push({ $: { "android:name": name, "android:resource": "@xml/shortcuts" } });
    app["meta-data"] = meta;
    return mod;
  });
}

function normalizeShortcuts(shortcuts) {
  if (!Array.isArray(shortcuts) || shortcuts.length === 0) {
    throw new Error("android-shortcuts requires the three launcher shortcuts in app.json.");
  }
  return shortcuts.map((shortcut) => {
    const icon = ICONS[shortcut.id];
    if (!icon || !shortcut.url || !shortcut.shortLabel) {
      throw new Error(`Unknown Android shortcut "${shortcut.id ?? ""}".`);
    }
    return {
      id: shortcut.id,
      shortLabel: shortcut.shortLabel,
      url: shortcut.url,
      icon: icon.name,
    };
  });
}

function writeShortcutResources(resDir, shortcuts) {
  write(path.join(resDir, "values/shortcut_colors.xml"), colorsXml());
  write(path.join(resDir, "xml/shortcuts.xml"), shortcutsXml(shortcuts));
  write(path.join(resDir, "values/shortcut_strings.xml"), stringsXml(shortcuts));
  for (const shortcut of shortcuts) {
    const icon = Object.values(ICONS).find((item) => item.name === shortcut.icon);
    if (!icon) continue;
    write(path.join(resDir, `drawable/${icon.name}.xml`), vectorXml(icon.foreground, "@color/shortcut_accent"));
    write(path.join(resDir, `drawable-v26/${icon.name}.xml`), adaptiveIconXml(icon.name));
    write(path.join(resDir, `drawable/${icon.name}_fg.xml`), vectorXml(icon.foreground, "@color/shortcut_accent"));
    write(path.join(resDir, `drawable/${icon.name}_mono.xml`), vectorXml(icon.monochrome, "@android:color/white"));
  }
}

function colorsXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <color name="shortcut_canvas">${CANVAS}</color>
  <color name="shortcut_accent">${ACCENT}</color>
</resources>
`;
}

function stringsXml(shortcuts) {
  const rows = shortcuts
    .map((shortcut) => `  <string name="shortcut_${shortcut.id.replace(/-/g, "_")}">${escapeXml(shortcut.shortLabel)}</string>`)
    .join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>
<resources>
${rows}
</resources>
`;
}

function shortcutsXml(shortcuts) {
  const rows = shortcuts
    .map(
      (shortcut) => `  <shortcut
    android:shortcutId="${escapeXml(shortcut.id)}"
    android:enabled="true"
    android:icon="@drawable/${shortcut.icon}"
    android:shortcutShortLabel="@string/shortcut_${shortcut.id.replace(/-/g, "_")}"
    android:shortcutLongLabel="@string/shortcut_${shortcut.id.replace(/-/g, "_")}">
    <intent
      android:action="android.intent.action.VIEW"
      android:data="${escapeXml(shortcut.url)}" />
  </shortcut>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${rows}
</shortcuts>
`;
}

function adaptiveIconXml(name) {
  return `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/shortcut_canvas" />
  <foreground android:drawable="@drawable/${name}_fg" />
  <monochrome android:drawable="@drawable/${name}_mono" />
</adaptive-icon>
`;
}

function vectorXml(body, color) {
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="108dp"
  android:height="108dp"
  android:viewportWidth="108"
  android:viewportHeight="108">
  <group android:translateX="18" android:translateY="18">
${body.replaceAll("{{color}}", color)}
  </group>
</vector>
`;
}

function barbell() {
  return `    <path android:fillColor="{{color}}" android:pathData="M8,33h6v6H8zM58,33h6v6h-6zM16,35h40v2H16zM22,28h4v16h-4zM46,28h4v16h-4z" />`;
}

function barcode() {
  return `    <path android:fillColor="{{color}}" android:pathData="M10,16h4v40h-4zM18,16h2v40h-2zM24,16h6v40h-6zM34,16h2v40h-2zM40,16h4v40h-4zM48,16h2v40h-2zM54,16h6v40h-6z" />`;
}

function capsule() {
  return `    <path android:fillColor="{{color}}" android:pathData="M24,28c-8,0 -14,6 -14,14s6,14 14,14h24c8,0 14,-6 14,-14s-6,-14 -14,-14H24zM36,30h4v32h-4z" />`;
}

function escapeXml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function write(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}

module.exports = withAndroidShortcuts;
module.exports.writeShortcutResources = writeShortcutResources;
module.exports.CANVAS = CANVAS;
module.exports.ACCENT = ACCENT;
