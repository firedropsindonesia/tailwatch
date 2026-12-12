#!/usr/bin/env bash
# Local free APK build (no Expo account). Requires JDK 17 + Android SDK 36.
# In the Muse VM the toolchain lives in ../toolchain and Java needs the
# local proxy forwarder (../toolchain/local_proxy.py on 127.0.0.1:18080)
# plus Muse Settings -> Permissions -> Direct network protocols:
# other_tcp = Ask (Java TCP is otherwise blocked).
set -euo pipefail
cd "$(dirname "$0")/.."
TOOLCHAIN="${TOOLCHAIN:-$PWD/../toolchain}"
export JAVA_HOME="${JAVA_HOME:-$TOOLCHAIN/jdk17}"
export ANDROID_HOME="${ANDROID_HOME:-$TOOLCHAIN/android-sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export TMPDIR="${TMPDIR:-$PWD/../tmp}"; mkdir -p "$TMPDIR"
export GRADLE_OPTS="-Xmx3072m -Dorg.gradle.workers.max=2"
[ -d android ] || CI=1 npx expo prebuild -p android --no-install
# Gradle memory + proxy (android/ is generated/gitignored)
cat >> android/gradle.properties <<'PROPS'
org.gradle.jvmargs=-Xmx3072m -XX:MaxMetaspaceSize=512m
org.gradle.workers.max=2
org.gradle.parallel=false
kotlin.daemon.jvmargs=-Xmx1024m
systemProp.http.proxyHost=127.0.0.1
systemProp.http.proxyPort=18080
systemProp.https.proxyHost=127.0.0.1
systemProp.https.proxyPort=18080
systemProp.http.nonProxyHosts=localhost|127.0.0.1
systemProp.https.nonProxyHosts=localhost|127.0.0.1
PROPS
echo "sdk.dir=$ANDROID_HOME" > android/local.properties
cd android
if [ -x "$TOOLCHAIN/gradle-9.4.1/bin/gradle" ]; then
  "$TOOLCHAIN/gradle-9.4.1/bin/gradle" assembleRelease --no-daemon
else
  ./gradlew assembleRelease --no-daemon
fi
APK=app/build/outputs/apk/release/app-release.apk
ls -lh "$APK" && "$ANDROID_HOME/build-tools/36.0.0/aapt2" dump badging "$APK" | head -3
