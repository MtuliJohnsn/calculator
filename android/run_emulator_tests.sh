#!/usr/bin/env bash
set -euo pipefail
mkdir -p emulator-results
# Explicitly disconnect the device; ADB remains connected to the emulator.
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
test "$(adb shell settings get global airplane_mode_on | tr -d '\r')" = "1"
adb shell settings get global wifi_on > emulator-results/wifi-state.txt
adb shell getprop ro.build.version.sdk > emulator-results/android-api.txt
adb shell dumpsys webviewupdate > emulator-results/webview-version.txt
set +e
gradle --no-daemon -p android :app:connectedDebugAndroidTest 2>&1 | tee emulator-results/gradle-test.log
status=${PIPESTATUS[0]}
set -e
adb logcat -d -s HABARI_TEST:I HABARI_WEB:W AndroidRuntime:E > emulator-results/device-log.txt || true
for name in emulator-home emulator-salary emulator-favorites; do
  if adb exec-out run-as uk.habari.calculator cat "files/$name.png" > "emulator-results/$name.png"; then
    if ! test -s "emulator-results/$name.png"; then rm -f "emulator-results/$name.png"; fi
  else
    rm -f "emulator-results/$name.png"
  fi
done
exit "$status"
