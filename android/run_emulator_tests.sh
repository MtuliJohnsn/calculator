#!/usr/bin/env bash
set -euo pipefail
mkdir -p emulator-results
adb shell wm size 1080x1920
adb shell wm density 420
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
test "$(adb shell settings get global airplane_mode_on | tr -d '\r')" = "1"
adb shell settings get global wifi_on > emulator-results/wifi-state.txt
adb shell getprop ro.build.version.sdk > emulator-results/android-api.txt
adb shell dumpsys webviewupdate > emulator-results/webview-version.txt

# Install test APKs manually: Gradle connectedDebugAndroidTest uninstalls them before screenshots can be retrieved.
gradle --no-daemon -p android :app:assembleDebug :app:assembleDebugAndroidTest 2>&1 | tee emulator-results/gradle-test.log
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
set +e
adb shell am instrument -w -r -e class uk.habari.calculator.OfflineEmulatorTest uk.habari.calculator.test/androidx.test.runner.AndroidJUnitRunner 2>&1 | tee emulator-results/instrumentation-results.txt
status=${PIPESTATUS[0]}
set -e
adb logcat -d -s HABARI_TEST:I HABARI_WEB:W AndroidRuntime:E > emulator-results/device-log.txt || true
if [ "$status" -ne 0 ] || ! grep -Eq '^OK \(1 test\)' emulator-results/instrumentation-results.txt || grep -Eq 'FAILURES!!!|INSTRUMENTATION_FAILED' emulator-results/instrumentation-results.txt; then
  echo "Android instrumentation failed" >&2; exit 1
fi
for name in emulator-home emulator-salary emulator-favorites emulator-fuel emulator-theme; do
  adb exec-out run-as uk.habari.calculator cat "files/$name.png" > "emulator-results/$name.png"
done
python3 - <<'PY'
from pathlib import Path
import struct
for f in Path('emulator-results').glob('*.png'):
    data=f.read_bytes()
    assert data[:8]==b'\x89PNG\r\n\x1a\n' and len(data)>1024, f"Not a usable PNG: {f}"
    w,h=struct.unpack('>II', data[16:24])
    assert min(w,h)>=1080 and max(w,h)<=2*min(w,h), (f,w,h)
    print(f"Real emulator screenshot: {f} ({w}x{h})")
assert len(list(Path('emulator-results').glob('*.png')))==5
PY

# Keep the original screenshot smoke test independent. Reset only this freshly
# installed app on the disposable CI emulator before the extended suite.
adb shell pm clear uk.habari.calculator
set +e
adb shell am instrument -w -r -e class uk.habari.calculator.ReleaseReadinessTest uk.habari.calculator.test/androidx.test.runner.AndroidJUnitRunner 2>&1 | tee emulator-results/regression-results.txt
status=${PIPESTATUS[0]}
set -e
adb logcat -d -s HABARI_TEST:I HABARI_WEB:W AndroidRuntime:E > emulator-results/regression-device-log.txt || true
if [ "$status" -ne 0 ] || ! grep -Eq '^OK \(27 tests\)' emulator-results/regression-results.txt || grep -Eq 'FAILURES!!!|INSTRUMENTATION_FAILED' emulator-results/regression-results.txt; then
  echo "Extended Android instrumentation failed" >&2; exit 1
fi
