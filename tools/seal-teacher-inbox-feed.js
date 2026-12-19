'use strict';
// Standard Node crypto; contains no keys, reports, credentials, or network calls.
const fs=require('node:fs');
const {randomBytes,createHash,createPublicKey,publicEncrypt,constants,createCipheriv}=require('node:crypto');
const enc=x=>Buffer.from(x).toString('base64url');
function dec(v){if(typeof v!=='string'||!/^[A-Za-z0-9_-]+$/.test(v))throw Error('Bad encoding');const b=Buffer.from(v,'base64url');if(enc(b)!==v)throw Error('Bad encoding');return b;}
function recipient(code){
 if(typeof code!=='string'||code.length>2500||!code.startsWith('TeacherInbox1.'))throw Error('Invalid public connection code');
 const j=JSON.parse(dec(code.slice('TeacherInbox1.'.length)).toString('utf8'));
 if(!j||j.kty!=='RSA'||!j.n||j.e!=='AQAB'||Object.keys(j).some(k=>!['kty','n','e','alg','key_ops','ext'].includes(k))||(j.alg&&j.alg!=='RSA-OAEP-256'))throw Error('Expected a public-only RSA-OAEP/SHA-256 key');
 const n=dec(j.n);if(n.length<256||n.length>512||n[0]<128)throw Error('Unsupported key length');
 const key=createPublicKey({key:{kty:'RSA',n:j.n,e:j.e},format:'jwk'});
 if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength<2048)throw Error('Unsupported key');
 return {key,kid:enc(createHash('sha256').update(n).digest().subarray(0,16))};
}
function cleanEntries(entries){
 if(!Array.isArray(entries)||entries.length>260)throw Error('Archive needs review; no records were discarded');
 const ids=new Set();
 return entries.map(o=>{
  if(!o||typeof o.id!=='string'||!/^[A-Za-z0-9_.:-]{1,140}$/.test(o.id)||ids.has(o.id)||
  typeof o.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(o.date)||!Number.isFinite(Date.parse(o.date))||new Date(o.date).toISOString().slice(0,10)!==o.date||
  typeof o.title!=='string'||!o.title.trim()||o.title.length>140||typeof o.project!=='string'||!o.project.trim()||o.project.length>80||
  typeof o.body!=='string'||!o.body.trim()||o.body.length>40000)throw Error('Invalid archive entry');
  ids.add(o.id);return {id:o.id,date:o.date,title:o.title,project:o.project,body:o.body};
 });
}
function seal(input){
 if(!input||!Array.isArray(input.codes)||input.codes.length<1||input.codes.length>8)throw Error('Expected one to eight approved browser codes');
 const message=Buffer.from(JSON.stringify({v:1,entries:cleanEntries(input.entries)})),recipients=Object.create(null);
 if(message.length>650000)throw Error('Archive exceeds one feed; no records were discarded');
 for(const code of input.codes){
  const {key,kid}=recipient(code);if(recipients[kid])continue;
  const secret=randomBytes(32),iv=randomBytes(12);
  try{
   const c=createCipheriv('aes-256-gcm',secret,iv,{authTagLength:16});c.setAAD(Buffer.from('TeacherDeskInbox-v1:'+kid));
   const data=Buffer.concat([c.update(message),c.final(),c.getAuthTag()]);
   const wrapped=publicEncrypt({key,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},secret);
   recipients[kid]={key:enc(wrapped),iv:enc(iv),data:enc(data)};
  }finally{secret.fill(0);}
 }
 const out={v:1,recipients};
 if(Buffer.byteLength(JSON.stringify(out))>950000)throw Error('Enrolled-browser archive exceeds one feed; no records were discarded');
 return out;
}
module.exports={recipient,seal};
if(require.main===module){try{process.stdout.write(JSON.stringify(seal(JSON.parse(fs.readFileSync(0,'utf8'))))+'\n');}catch(error){process.stderr.write((error instanceof SyntaxError?'Invalid JSON':error.message)+'\n');process.exitCode=1;}}
