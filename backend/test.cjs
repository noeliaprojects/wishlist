// Local tests with an in-memory stand-in for Apps Script services. No real data.
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const db={};const props={WL_DB:'test',WL_PHOTOS:'photos'};const files={};
function sheet(name){
 const grid=db[name];return{
 getLastRow:()=>grid.length,
 getRange(r,c,n=1,m=1){return{getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>grid[r+i-1]?.[c+j-1]??'')),setValues(vals){vals.forEach((v,i)=>{grid[r+i-1]??=[];v.forEach((x,j)=>grid[r+i-1][c+j-1]=typeof x==='string'&&x[0]==="'"?x.slice(1):x)});},setValue(x){this.setValues([[x]])}}},
 deleteRow(r){grid.splice(r-1,1)}
 }
}
const ss={getSheetByName:n=>db[n]?sheet(n):null};
const env={console,Date,JSON,SpreadsheetApp:{openById:()=>ss,flush(){}},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({setMimeType(){return t}})},Utilities:{getUuid:crypto.randomUUID,DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(alg,s)=>[...crypto.createHash(alg).update(s).digest()],base64Decode:s=>Buffer.from(s,'base64'),base64Encode:b=>Buffer.from(b).toString('base64'),newBlob:(b,t,n)=>({getContentType:()=>t,getBytes:()=>b})},DriveApp:{getFolderById:()=>({createFile(blob){const id=crypto.randomUUID();files[id]=blob;return{getId:()=>id}}}),getFileById:id=>({getBlob:()=>files[id]})}};
const ctx=vm.createContext(env);
vm.runInContext(fs.readFileSync(__dirname+'/Code.gs','utf8'),ctx);
const schema=vm.runInContext('WL_SCHEMA',ctx);for(const n in schema)db[n]=[Array.from(schema[n])];
ctx.ss=ss;
const call=q=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(q)}}));
const token=()=>crypto.randomBytes(32).toString('hex');
const admin=vm.runInContext("invite_(ss,'admin')",ctx);
const a=token(),b=token(),c=token();
function join(t,i,n){const r=call({action:'join',token:t,invite:i,name:n,day:1,month:2});assert.equal(r.ok,true,r.error);return r.state.user;}
const aid=join(a,admin,'A');
assert.equal(call({action:'join',token:token(),invite:admin,name:'No'}).ok,false);
const r=call({action:'invite',token:a});assert.equal(r.ok,true);
const bid=join(b,r.invite,'B');
const cid=join(c,call({action:'invite',token:b}).invite,'C');
assert.equal(call({action:'state',token:token()}).code,'AUTH');
const photo='data:image/png;base64,iVBORw0KGgo=';
const add=call({action:'saveItem',token:a,name:'=1+1',details:'azul',link:'https://example.com',hearts:5,photo});assert.equal(add.ok,true,add.error);
const id=add.state.items[0].id;
assert.equal(add.state.items[0].name,'=1+1');
assert.equal(call({action:'photo',token:b,id}).photo,photo);
assert.equal(call({action:'saveItem',token:b,id,name:'mal',hearts:2}).ok,false);
assert.equal(call({action:'deleteItem',token:b,id}).ok,false);
assert.equal(call({action:'reserve',token:a,id}).ok,false);
assert.equal(call({action:'reserve',token:b,id}).ok,true);
assert.equal(call({action:'reserve',token:c,id}).ok,false);
let aSnap=call({action:'state',token:a}).state;
assert.equal('status' in aSnap.items[0],false);assert.equal('by' in aSnap.items[0],false);
let cSnap=call({action:'state',token:c}).state;
assert.equal(cSnap.items[0].status,'Reservado');assert.equal(cSnap.items[0].by,bid);
assert.equal(call({action:'cancel',token:c,id}).ok,false);
assert.equal(call({action:'buy',token:b,id}).ok,true);
assert.equal(call({action:'state',token:c}).state.items[0].status,'Comprado');
assert.equal('status' in call({action:'state',token:a}).state.items[0],false);
assert.equal(call({action:'saveItem',token:a,id,name:'Nuevo',details:'azul',link:'https://example.com',hearts:4}).ok,true);
assert.equal(call({action:'state',token:b}).state.items[0].status,'Comprado');
assert.equal(call({action:'cancel',token:b,id}).ok,true);
assert.equal('status' in call({action:'state',token:c}).state.items[0],false);
assert.equal(call({action:'birthday',token:c,target:'new',name:'D',day:29,month:2}).ok,true);
assert.equal(call({action:'birthday',token:c,target:'new',name:'D',day:31,month:2}).ok,false);
assert.equal(call({action:'deleteItem',token:a,id}).ok,true);
assert.equal(call({action:'photo',token:b,id}).ok,false);
assert.equal(call({action:'state',token:c}).state.items.length,0);
assert.equal(call({action:'state',token:a}).state.people.some(p=>'token_hash' in p),false);
assert.equal(db.Usuarios.some(r=>r.includes(a)||r.includes(b)||r.includes(c)),false);
console.log('PASS: invitations, authenticated access, profile separation, image permissions, owner-only editing, atomic claim logic, hidden recipient state, cancellation, birthdays, and deletion.');
