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
const call=q=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify({protocol:2,...q})}}));
const token=()=>crypto.randomBytes(32).toString('hex');
for(const [id,nombre] of [['g1','Familia 1'],['g2','Familia 2'],['g3','Familia 3']])db.Grupos.push([id,nombre,new Date().toISOString()]);
const rootInvite=vm.runInContext("invite_(ss,'admin',[])",ctx);
const a=token(),p=token(),b=token(),c=token(),d=token(),pending=token();
function good(q){const r=call(q);assert.equal(r.ok,true,r.error);return r;}
function nope(q){assert.equal(call(q).ok,false);}
function join(t,i,n){return good({action:'join',token:t,invite:i,name:n,day:1,month:2}).state;}
const main=join(a,rootInvite,'Admin');const aid=main.user;assert.equal(main.admin,true);assert.equal(main.groups.length,3);
nope({action:'join',token:token(),invite:rootInvite,name:'No'});
function ask(t,n,groups){return join(t,good({action:'invite',token:a,groups}).invite,n);}
function approve(userId,groups){return good({action:'setMemberships',token:a,userId,groups}).state;}
const par=ask(p,'Padres',['g1','g2','g3']);const pid=par.user;
assert.equal(par.groups.length,0);assert.equal(par.people.length,1);assert.equal(par.items.length,0);assert.equal(par.adminPeople,undefined);
nope({action:'invite',token:p,groups:['g1']});nope({action:'state',token:token()});nope({action:'setMemberships',token:p,userId:pid,groups:['g1']});
approve(pid,['g1','g2','g3']);
const bid=ask(b,'Tíos A',['g1']).user;approve(bid,['g1']);
const cid=ask(c,'Tíos B',['g2']).user;approve(cid,['g2']);
const did=ask(d,'Tíos C',['g3']).user;approve(did,['g3']);
const pend=ask(pending,'Pendiente',['g1']);assert.equal(pend.groups.length,0);
const state=t=>good({action:'state',token:t}).state;
assert.deepEqual(state(b).groups.map(g=>g.id),['g1']);assert.equal(state(p).groups.length,3);
assert.equal(state(b).people.some(x=>x.id===cid||x.id===did||x.id===pend.user),false);
assert.deepEqual(state(b).people.find(x=>x.id===pid).groups,['g1']);
assert.equal('adminPeople' in state(b),false);assert.equal(state(a).adminPeople.some(x=>x.id===pend.user),true);
nope({action:'setGroup',token:b,name:'Grupo ilegal'});nope({action:'invite',token:b,groups:['g2']});
const photo='data:image/png;base64,iVBORw0KGgo=';
function make(t,name){const s=good({action:'saveItem',token:t,name,details:'azul',link:'https://example.com',hearts:5,photo}).state;return s.items.find(i=>i.name===name).id;}
nope({action:'saveItem',token:pending,name:'No',hearts:2,photo});
const id=make(p,'=1+1');const privateId=make(c,'Solo grupo 2');
assert.equal(state(b).items.some(i=>i.id===privateId),false);assert.equal(state(b).items.some(i=>i.id===id),true);
nope({action:'photo',token:b,id:privateId});nope({action:'reserve',token:b,id:privateId});nope({action:'buy',token:b,id:privateId});nope({action:'deleteItem',token:b,id:privateId});
assert.equal(good({action:'photo',token:b,id}).photo,photo);
nope({action:'saveItem',token:b,id,name:'mal',hearts:2});nope({action:'deleteItem',token:b,id});nope({action:'reserve',token:p,id});
good({action:'reserve',token:b,id});nope({action:'reserve',token:c,id});
let parentItem=state(p).items.find(x=>x.id===id);assert.equal('status' in parentItem,false);assert.equal('by' in parentItem,false);assert.equal('byLabel' in parentItem,false);
let cItem=state(c).items.find(x=>x.id===id);assert.equal(cItem.status,'Reservado');assert.equal('by' in cItem,false);assert.equal(cItem.byLabel,'otra persona');
assert.equal(state(a).items.find(x=>x.id===id).by,bid);nope({action:'cancel',token:c,id});good({action:'buy',token:b,id});assert.equal(state(c).items.find(x=>x.id===id).status,'Comprado');
assert.equal('status' in state(p).items.find(x=>x.id===id),false);
good({action:'saveItem',token:p,id,name:'Nuevo',details:'azul',link:'https://example.com',hearts:4});assert.equal(state(b).items.find(x=>x.id===id).status,'Comprado');
good({action:'cancel',token:b,id});assert.equal('status' in state(c).items.find(x=>x.id===id),false);
good({action:'birthday',token:c,target:'new',group:'g2',name:'D',day:29,month:2});assert.equal(state(b).extra.length,0);assert.equal(state(c).extra.length,1);nope({action:'birthday',token:b,target:'new',group:'g2',name:'Inválido',day:1,month:2});nope({action:'birthday',token:b,target:cid,day:1,month:2});
// Add and remove an overlapping membership; direct data access must change immediately.
approve(bid,['g1','g2']);assert.equal(state(b).items.some(i=>i.id===privateId),true);assert.equal(good({action:'photo',token:b,id:privateId}).photo,photo);
approve(bid,['g1']);assert.equal(state(b).items.some(i=>i.id===privateId),false);nope({action:'photo',token:b,id:privateId});
approve(bid,[]);assert.equal(state(b).items.length,0);assert.equal(state(b).people.length,1);nope({action:'photo',token:b,id});
const newer=good({action:'setGroup',token:a,name:'Familia nueva'}).state;const gid=newer.groups.find(g=>g.name==='Familia nueva').id;assert.equal(newer.groups.length,4);good({action:'setGroup',token:a,id:gid,name:'Amigos'});assert.equal(state(c).groups.some(g=>g.id===gid),false);approve(cid,['g2',gid]);assert.equal(state(c).groups.some(g=>g.id===gid),true);
good({action:'deleteItem',token:p,id});nope({action:'photo',token:c,id});assert.equal(state(c).items.some(i=>i.id===id),false);
assert.equal(state(a).people.some(p=>'token_hash' in p),false);assert.equal(db.Usuarios.some(r=>r.includes(a)||r.includes(b)||r.includes(c)),false);
assert.equal(call({protocol:1,action:'state',token:a}).code,'VERSION');
console.log('PASS: private registration, pending approval, admin-only groups, overlapping memberships, group privacy, direct photo/claim checks, cross-group duplicate prevention and anonymous cross-group buyers, hidden recipient claim, group birthdays, revocation, and token safety.');
