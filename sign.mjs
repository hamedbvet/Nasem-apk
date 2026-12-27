// Run by Capacitor after it copies the web files: sign every build with the same key.
import fs from 'node:fs';
const file = 'android/app/build.gradle';
if (fs.existsSync(file)) {
  let g = fs.readFileSync(file, 'utf8');
  if (!g.includes('// fixed-signing')) {
    if (!fs.existsSync('app.keystore')) throw new Error('app.keystore is missing');
    g = g.replace(/versionCode \d+/, 'versionCode ' + (100 + Number(process.env.GITHUB_RUN_NUMBER || 1)));
    g += `
// fixed-signing
android { signingConfigs { debug {
  storeFile file('../../app.keystore'); storePassword 'android'
  keyAlias 'androiddebugkey'; keyPassword 'android'
} } }
`;
    fs.writeFileSync(file, g);
  }
  console.log('SIGNING: fixed key applied');
}
