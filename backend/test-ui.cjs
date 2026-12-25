// DOM event/render smoke tests with a simulated browser and API. No real data.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const src=fs.readFileSync(__dirname+'/../app.js','utf8');
const token='a'.repeat(64),a='a'.repeat(32),b='b'.repeat(32),c='c'.repeat(32);
const groups=[{id:'g1',name:'Familia 1'},{id:'g2',name:'Familia 2'}];
const people=[{id:a,name:'Administradora',groups:['g1','g2'],configured:true},{id:b,name:'Persona Uno',groups:['g1'],configured:true},{id:c,name:'Persona Dos',groups:['g2'],configured:true}];
const admin={version:2,user:a,admin:true,groups,people,items:[],extra:[],adminPeople:people.map(p=>({id:p.id,name:p.name,admin:p.id===a,groups:p.groups,requestedGroups:[]}))};
const normal={version:2,user:b,admin:false,groups:[groups[0]],people:[{...people[0],groups:['g1']},people[1]],items:[],extra:[]};
const pending={version:2,user:b,admin:false,groups:[],people:[{...people[1],groups:[]}],items:[],extra:[]};
function harness({connected=true,initial=admin,oldLocal=false}={}){
 let snapshot=initial;const listeners={},requests=[],data=new Map(connected?[['wishlist-token-v1',token]]:[]),session=new Map();
 if(oldLocal)data.set('wishlist-local-v1',JSON.stringify({people:[{id:'z',name:'DatosPrivadosPrevios',configured:true}],items:[],extra:[],prefs:{},user:'z'}));
 const storage=m=>({getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)});
 const root={innerHTML:'',addEventListener:(k,fn)=>listeners[k]=fn,querySelectorAll:()=>[],querySelector:()=>null};
 const url=new URL('https://example.test/wishlist/');
 const ctx={console,URL,URLSearchParams,structuredClone,crypto:crypto.webcrypto,Date,JSON,Map,Set,AbortController,setTimeout,clearTimeout,setInterval:()=>0,location:url,history:{replaceState(){}},window:{WISHLIST_API_URL:connected?'https://script.google.com/macros/s/test/exec':'',addEventListener(){}},localStorage:storage(data),sessionStorage:storage(session),navigator:{},matchMedia:()=>({matches:false,addEventListener(){}}),document:{querySelector:()=>root,documentElement:{style:{setProperty(){}}},body:{style:{}},addEventListener(){}},FormData:class{constructor(t){this.f=t.fields}get(k){return this.f[k]??null}getAll(k){return this.f[k]||[]}},fetch:async(url,options)=>{const q=JSON.parse(options.body);requests.push(q);assert.equal(q.protocol,2);const payload=q.action==='invite'?{ok:true,invite:'d'.repeat(64)}:{ok:true,state:snapshot};return{ok:true,json:async()=>payload}},confirm:()=>true};
 vm.runInNewContext(src,ctx);
 return {html:()=>root.innerHTML,requests,change:(id,value)=>listeners.change({target:{id,value}}),click:dataset=>listeners.click({target:{closest:()=>({dataset})}}),submit:(type,fields,id)=>listeners.submit({preventDefault(){},target:{dataset:{form:type,id},fields}}),setState:s=>snapshot=s};
}
const settle=()=>new Promise(r=>setImmediate(r));
(async()=>{
 const pub=harness({connected:false,oldLocal:true});assert.match(pub.html(),/Acceso privado/);assert.doesNotMatch(pub.html(),/DatosPrivadosPrevios/);assert.equal(pub.requests.length,0);
 const x=harness();await settle();assert.match(x.html(),/Hola, Administradora/);assert.match(x.html(),/Persona Uno/);assert.doesNotMatch(x.html(),/Persona Dos/);
 x.change('groupselect','g2');assert.match(x.html(),/Persona Dos/);assert.doesNotMatch(x.html(),/Persona Uno/);
 await x.click({page:'profile'});assert.match(x.html(),/Administrar grupos/);
 await x.click({page:'groups'});assert.match(x.html(),/Personas y accesos/);assert.match(x.html(),/Persona Uno/);assert.match(x.html(),/Persona Dos/);
 await x.submit('membership',{groups:['g1','g2']},b);assert.equal(x.requests.at(-1).action,'setMemberships');assert.deepEqual(x.requests.at(-1).groups,['g1','g2']);
 await x.submit('group',{name:'Amigos'},'');assert.equal(x.requests.at(-1).action,'setGroup');
 await x.click({page:'share'});await x.click({makeinvite:''});assert.deepEqual(x.requests.at(-1).groups,['g2']);assert.match(x.html(),/#invite=/);assert.match(x.html(),/aprobación/);
 const y=harness({initial:normal});await settle();await y.click({page:'profile'});assert.doesNotMatch(y.html(),/Administrar grupos/);await y.click({page:'groups'});assert.doesNotMatch(y.html(),/Personas y accesos/);
 const z=harness({initial:pending});await settle();assert.match(z.html(),/Acceso pendiente/);assert.doesNotMatch(z.html(),/Administradora|Persona Dos|Administrar grupos/);z.setState(normal);await z.click({refresh:''});assert.match(z.html(),/Hola, Persona Uno/);
 const outdated=harness({initial:{...admin,version:1}});await settle();assert.match(outdated.html(),/versión segura de grupos/);assert.doesNotMatch(outdated.html(),/Persona Uno|Persona Dos/);
 console.log('PASS: public landing hides local data, group selection, administration screens/actions, invite scope, pending approval, role UI and old-service rejection.');
})().catch(e=>{console.error(e);process.exitCode=1});
