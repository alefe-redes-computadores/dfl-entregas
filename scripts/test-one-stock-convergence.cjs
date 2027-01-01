'use strict';
// Custo efetivo, preço e bebida (engenharia GPT) dentro do gate único do projeto.
const {execFileSync}=require('node:child_process');
execFileSync(process.execPath,['--experimental-strip-types','--test',
  'scripts/one-stock-effective-cost.test.mjs','scripts/one-stock-pricing.test.mjs','scripts/one-stock-beverage.test.mjs'],{stdio:'inherit'});
console.log('ONE stock convergence PASS');
