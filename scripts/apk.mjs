// Copies the web build into the Android project and assembles a signed APK in release/.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
const assets = 'android/app/src/main/assets';
rmSync(assets, { recursive: true, force: true });
cpSync('dist', `${assets}/www`, { recursive: true, filter: (f) => !f.endsWith('.woff') });
const local = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
execFileSync(existsSync(`android/${local}`) ? local : 'gradle', ['--no-daemon', '-q', 'assembleRelease'], { cwd: 'android', stdio: 'inherit' });
mkdirSync('release', { recursive: true });
cpSync('android/app/build/outputs/apk/release/app-release.apk', 'release/gallows-hand.apk');
console.log('release/gallows-hand.apk');
