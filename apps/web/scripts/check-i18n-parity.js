/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS helper executed directly by Node. */
const fs = require('fs');
const path = require('path');
const en = JSON.parse(fs.readFileSync(path.join(__dirname,'../src/messages/en.json'),'utf8'));
const ar = JSON.parse(fs.readFileSync(path.join(__dirname,'../src/messages/ar.json'),'utf8'));
function flatten(o,p=''){const r={};for(const k in o){const v=o[k];const key=p?p+'.'+k:k;if(v&&typeof v==='object'&&!Array.isArray(v))Object.assign(r,flatten(v,key));else r[key]=v;}return r;}
const fe=flatten(en),fa=flatten(ar);
const missingInAr=Object.keys(fe).filter(k=>!(k in fa));
const missingInEn=Object.keys(fa).filter(k=>!(k in fe));
if(missingInAr.length||missingInEn.length){console.error('i18n parity failed');console.error('missing in ar:',missingInAr);console.error('missing in en:',missingInEn);process.exit(1);}
console.warn('i18n parity OK:',Object.keys(fe).length,'keys');
