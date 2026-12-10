import fs from 'node:fs';
const root='android/app/src/main/java/com/dfl/entregas';
const activityPath=root+'/MainActivity.java',gradlePath='android/app/build.gradle';
const anchor='registerPlugin(AdminLauncherPlugin.class);',registration='registerPlugin(DflReceiptOcrPlugin.class);';
const dependency="implementation 'com.google.mlkit:text-recognition:16.0.1'";
let activity=fs.readFileSync(activityPath,'utf8');
if(!activity.includes(anchor))throw Error('OCR: registro Admin deve existir antes da integração.');
if(!activity.includes(registration)){activity=activity.replace(anchor,anchor+'\n        '+registration);fs.writeFileSync(activityPath,activity);}
let gradle=fs.readFileSync(gradlePath,'utf8');
if(!gradle.includes(dependency)){
  if(!/\bdependencies\s*\{/.test(gradle))throw Error('OCR: bloco Gradle não encontrado.');
  gradle=gradle.replace(/\bdependencies\s*\{/,'dependencies {\n    '+dependency);
  fs.writeFileSync(gradlePath,gradle);
}
fs.copyFileSync('native/receipt-ocr/DflReceiptOcrPlugin.java',root+'/DflReceiptOcrPlugin.java');
if(!fs.readFileSync(activityPath,'utf8').includes(registration)||!fs.readFileSync(gradlePath,'utf8').includes(dependency))throw Error('OCR: integração nativa incompleta.');
console.log('DFL_RECEIPT_OCR_ANDROID_READY (bundled Latin recognition)');
