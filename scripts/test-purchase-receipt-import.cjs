const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const m={exports:{}};
const output=ts.transpileModule(fs.readFileSync('lib/operation/purchase-receipt.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
new Function('require','module','exports',output)(require,m,m.exports);
const {readPurchaseReceipt:read,receiptUnitFactor:factor}=m.exports;
const result=read('001 7890000000001 ARROZ 2 UN X 10,00 20,00\n002 7890000000001 ARROZ 1 UN X 10,00 10,00\nTOMATE 0,500 KG X 8,00 4,00\nTOTAL A PAGAR 34,00');
assert.equal(result.error,null);assert.equal(result.items.length,2);assert.equal(result.items[0].quantity,3);assert.deepEqual(result.items[0].lines,[1,2]);assert.equal(result.subtotalCents,3400);assert.equal(result.declaredTotalCents,3400);
assert.equal(read('BANANA\nQtd.: 0,500 UN: KG Vl.Unit.: 8,00 Vl.Total: 4,00').items[0].unit,'kg');
assert.equal(read('ARROZ 1 UN X 10,00 10,00\nARROZ 1 UN X 11,00 11,00').items.length,2);
assert.equal(read('001 7890000000001 ARROZ 1 UN X 10,00 10,00\n002 7890000000002 ARROZ 1 UN X 10,00 10,00').items.length,2);
assert.equal(read('BANANA 0,500 KG X 2,01 1,01\nBANANA 0,500 KG X 2,01 1,01').items.length,2);
for(const row of ['ARROZ 2 UN X 10,00 19,00','ARROZ 0,5 UN X 10,00 5,00','ARROZ 0 UN X 10,00 0,00','ARROZ 2 UN X 10,00','DESCONTO 1 UN X 1,00 1,00','ARROZ 1 UN X 1,2345 1,23']){
 const r=read(row);assert.equal(r.items.length,0,row);assert.equal(r.unrecognized.length,1,row);
}
assert.equal(read('ARROZ 1 UN X 1.234,56 1.234,56').subtotalCents,123456);
assert.equal(read('TOTAL A PAGAR 1,00\nTOTAL A PAGAR 2,00').error!==null,true);
assert.equal(read('x'.repeat(24001)).error!==null,true);
assert.equal(factor('g','kg'),.001);assert.equal(factor('kg','g'),1000);assert.equal(factor('un','kg'),null);
const form=fs.readFileSync('components/stock-supplies/StockSupplyForm.tsx','utf8'),sheet=fs.readFileSync('components/stock-supplies/ReceiptImportSheet.tsx','utf8'),native=fs.readFileSync('native/receipt-ocr/DflReceiptOcrPlugin.java','utf8');
assert(form.includes('items.some(item=>item.receiptSource)')&&form.includes('useAppStore.getState().user?.uid!==uid')&&form.includes('receiptApplyLock.current=true'));
assert(form.includes('receiptSource,\n            ...item')&&form.includes('manualQuantityIds.current.add(id)'));
assert(sheet.includes('!ack||!parsed.items.length||Boolean(parsed.error)')&&!sheet.includes('useAppStore')&&!sheet.includes('fetch('));
assert(native.includes('ACTION_OPEN_DOCUMENT')&&native.includes('InputImage.fromFilePath')&&native.includes('TextRecognizerOptions.DEFAULT_OPTIONS')&&!native.includes('HttpURLConnection'));
assert(fs.readFileSync('scripts/patch-android-receipt-ocr.mjs','utf8').includes("com.google.mlkit:text-recognition:16.0.1"));
console.log('Receipt import: exact arithmetic, repeat lines, incompatible units, review and local-only boundaries PASS');
