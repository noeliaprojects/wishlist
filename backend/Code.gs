/**
 * Wishlist Google Apps Script, bound to the private Wishlist spreadsheet.
 * No database identifiers or secrets are committed to the public repository.
 * Run inicializarWishlist from the script editor, then deploy as a web app.
 */
const WL_SCHEMA = {
  Productos: ['id','propietario_id','nombre','detalles','enlace_usuario','foto_id','corazones','precio_eur','enlace_oferta','tienda','envio_eur','fecha_revision','estado_revision','creado','actualizado','eliminado'],
  Usuarios: ['id','nombre','dia','mes','token_hash','activo','creado'],
  Reservas: ['producto_id','comprador_id','estado','actualizado'],
  'Cumpleaños': ['id','nombre','dia','mes','creado_por'],
  Invitaciones: ['token_hash','creado_por','caduca','usado_por','creado']
};
const WL_WEB = 'https://noeliaprojects.github.io/wishlist/';
const WL_MAX_PHOTO = 8 * 1024 * 1024;
const WL_INVITE_MS = 7 * 24 * 60 * 60 * 1000;

function inicializarWishlist() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw Error('Abre Apps Script desde Extensiones de la hoja de Wishlist.');
  checkSchema_(ss);
  const parents = DriveApp.getFileById(ss.getId()).getParents();
  if (!parents.hasNext()) throw Error('No se encuentra la carpeta de Wishlist.');
  const parent = parents.next();
  const folders = parent.getFoldersByName('Fotografías');
  if (!folders.hasNext()) throw Error('No se encuentra la carpeta Fotografías.');
  const folder = folders.next();
  if (folders.hasNext()) throw Error('Hay varias carpetas Fotografías. Deja una sola.');
  PropertiesService.getScriptProperties().setProperties({WL_DB:ss.getId(),WL_PHOTOS:folder.getId()});
  ss.setSpreadsheetTimeZone('Europe/Madrid');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try {
    if (rows_(ss,'Usuarios').some(r=>active_(r.activo))) {
      console.log('La aplicación ya está inicializada; crea invitaciones desde el perfil.');
      return;
    }
    // Invalidate any earlier unclaimed bootstrap invitations.
    rows_(ss,'Invitaciones').filter(r=>r.creado_por==='admin'&&!r.usado_por).forEach(r=>update_(ss,'Invitaciones',r,{caduca:new Date(0).toISOString()}));
    const token = invite_(ss,'admin');
    console.log('Invitación inicial privada, válida durante 7 días: '+WL_WEB+'#invite='+token);
  } finally { SpreadsheetApp.flush();lock.releaseLock(); }
}

function doGet() { return json_({ok:true,service:'wishlist',version:1}); }
function doPost(e) {
  let lock;
  try {
    const body=e && e.postData && e.postData.contents;
    if (!body||body.length>12*1024*1024) fail_('Solicitud inválida.');
    let q;try{q=JSON.parse(body)}catch(_){fail_('Solicitud inválida.')}
    if(!q||typeof q!=='object'||Array.isArray(q))fail_('Solicitud inválida.');
    const p=PropertiesService.getScriptProperties();
    const id=p.getProperty('WL_DB');
    if(!id||!p.getProperty('WL_PHOTOS'))fail_('La aplicación aún no está configurada.');
    const ss=SpreadsheetApp.openById(id);
    lock=LockService.getScriptLock();
    if(!lock.tryLock(20000))fail_('Hay mucha actividad. Vuelve a intentarlo.');
    let result=run_(ss,q);
    SpreadsheetApp.flush();
    return json_({ok:true,...result});
  } catch(e) {
    if(e && e.wishlist) return json_({ok:false,error:e.message,code:e.code||'REQUEST'});
    // Do not return or log raw errors, request data, tokens, or reservation details.
    return json_({ok:false,error:'No se pudo completar la operación. Inténtalo de nuevo.',code:'SERVER'});
  } finally {if(lock)try{lock.releaseLock()}catch(_){}}
}

function run_(ss,q) {
  if(q.action==='join')return join_(ss,q);
  const me=auth_(ss,q.token);
  switch(q.action) {
    case 'state':return {state:snapshot_(ss,me.id)};
    case 'invite': return {invite:invite_(ss,me.id)};
    case 'profile':{
      const p=profile_(q);
      update_(ss,'Usuarios',me,p);break;
    }
    case 'birthday':{
      const p=date_(q.day,q.month,true);
      if(q.target==='new'){
        insert_(ss,'Cumpleaños',{id:uid_(),nombre:name_(q.name),...p,creado_por:me.id});
      }else{
        const target=rows_(ss,'Usuarios').find(r=>r.id===q.target&&active_(r.activo));
        if(!target)fail_('No se encuentra la persona.');
        update_(ss,'Usuarios',target,p);
      }break;
    }
    case 'deleteBirthday':{
      const r=rows_(ss,'Cumpleaños').find(r=>r.id===q.id);
      if(!r||r.creado_por!==me.id)fail_('No puedes eliminar este cumpleaños.');
      sheet_(ss,'Cumpleaños').deleteRow(r._row);break;
    }
    case 'saveItem': saveItem_(ss,me,q);break;
    case 'deleteItem':{
      const item=item_(ss,q.id);
      if(item.propietario_id!==me.id)fail_('No puedes eliminar este producto.');
      update_(ss,'Productos',item,{eliminado:true,actualizado:time_()});
      // Remove any claim without exposing it to the recipient.
      const claim=rows_(ss,'Reservas').find(r=>r.producto_id===item.id);
      if(claim)sheet_(ss,'Reservas').deleteRow(claim._row);
      break;
    }
    case 'reserve':case 'buy':case 'cancel':claim_(ss,me,q);break;
    case 'photo':{
      const item=item_(ss,q.id);
      if(!item.foto_id)fail_('La fotografía no está disponible.');
      const blob=DriveApp.getFileById(String(item.foto_id)).getBlob();
      const mime=String(blob.getContentType());
      if(!/^image\/(jpeg|png|webp|gif)$/.test(mime))fail_('Formato de fotografía no disponible.');
      const bytes=blob.getBytes();
      if(bytes.length>WL_MAX_PHOTO)fail_('Fotografía demasiado grande.');
      return {photo:'data:'+mime+';base64,'+Utilities.base64Encode(bytes)};
    }
    default:fail_('Operación no disponible.');
  }
  return {state:snapshot_(ss,me.id)};
}

function join_(ss,q) {
  const chosen=validToken_(q.token),inviteToken=validToken_(q.invite);
  if(!chosen||!inviteToken)fail_('Invitación no válida.');
  const users=rows_(ss,'Usuarios');
  const existing=users.find(r=>r.token_hash===hash_(chosen)&&active_(r.activo));
  if(existing)return {state:snapshot_(ss,existing.id)};
  const invitation=rows_(ss,'Invitaciones').find(r=>r.token_hash===hash_(inviteToken));
  const activeUsers=users.filter(r=>active_(r.activo));
  if(!invitation||invitation.usado_por||!(new Date(invitation.caduca).getTime()>Date.now())||
      (invitation.creado_por==='admin'?activeUsers.length!==0:!activeUsers.some(r=>r.id===invitation.creado_por)))fail_('Invitación caducada o ya utilizada.');
  const p=profile_(q),id=uid_();
  insert_(ss,'Usuarios',{id,...p,token_hash:hash_(chosen),activo:true,creado:time_()});
  update_(ss,'Invitaciones',invitation,{usado_por:id});
  return {state:snapshot_(ss,id)};
}
function invite_(ss,creator){
  const token=uid_()+uid_();
  insert_(ss,'Invitaciones',{token_hash:hash_(token),creado_por:creator,caduca:new Date(Date.now()+WL_INVITE_MS).toISOString(),usado_por:'',creado:time_()});
  return token;
}
function auth_(ss,token){
  if(!validToken_(token))fail_('Inicia sesión con tu código personal.', 'AUTH');
  const me=rows_(ss,'Usuarios').find(r=>r.token_hash===hash_(token)&&active_(r.activo));
  if(!me)fail_('Tu acceso no es válido.', 'AUTH');return me;
}
function snapshot_(ss,id){
  // Only reservation fields for OTHER recipients are ever serialized.
  const people=rows_(ss,'Usuarios').filter(r=>active_(r.activo)).map(r=>({id:r.id,name:r.nombre,day:Number(r.dia)||0,month:Number(r.mes)||0,configured:true}));
  const claims=rows_(ss,'Reservas');
  const items=rows_(ss,'Productos').filter(r=>!active_(r.eliminado)&&people.some(p=>p.id===r.propietario_id)).map(r=>{
    const price=numberOrNull_(r.precio_eur),shipping=numberOrNull_(r.envio_eur);
    const item={id:r.id,owner:r.propietario_id,name:r.nombre,details:r.detalles,userLink:r.enlace_usuario,
      link:validLink_(r.enlace_oferta)||validLink_(r.enlace_usuario),hasPhoto:!!r.foto_id,photoVersion:r.foto_id?hash_(String(r.foto_id)).slice(0,20):'',hearts:Math.max(1,Math.min(5,Number(r.corazones)||3)),
      price,shipping,shop:r.tienda||'',reviewedAt:iso_(r.fecha_revision),reviewStatus:r.estado_revision||'',createdAt:iso_(r.creado)};
    // Do not expose a claim or even its existence to its recipient.
    if(r.propietario_id!==id){
      const claim=claims.find(c=>c.producto_id===r.id&&(c.estado==='Reservado'||c.estado==='Comprado'));
      if(claim){item.status=claim.estado;item.by=claim.comprador_id;}
    }
    return item;
  }).reverse();
  const extra=rows_(ss,'Cumpleaños').map(r=>({id:r.id,name:r.nombre,day:Number(r.dia),month:Number(r.mes),canDelete:r.creado_por===id}));
  return {user:id,people,items,extra};
}
function saveItem_(ss,me,q){
  const x=q.id?item_(ss,q.id):null;
  if(x&&x.propietario_id!==me.id)fail_('No puedes editar este producto.');
  const data={nombre:txt_(q.name,160),detalles:txt_(q.details,1500),enlace_usuario:validLink_(q.link),corazones:Number(q.hearts)};
  if(!Number.isInteger(data.corazones)||data.corazones<1||data.corazones>5)fail_('La prioridad debe ser de 1 a 5.');
  if(q.link&&!data.enlace_usuario)fail_('Añade un enlace válido.');
  const id=x?x.id:uid_();
  if(q.photo) data.foto_id=storePhoto_(id,q.photo);
  else if(!x||!x.foto_id)fail_('Añade una fotografía.');
  data.actualizado=time_();
  if(!x||data.foto_id||data.nombre!==x.nombre||data.detalles!==x.detalles||data.enlace_usuario!==x.enlace_usuario)Object.assign(data,{precio_eur:'',enlace_oferta:'',tienda:'',envio_eur:'',fecha_revision:'',estado_revision:'Pendiente'});
  if(x)update_(ss,'Productos',x,data);
  else insert_(ss,'Productos',{id,propietario_id:me.id,...data,creado:time_(),eliminado:false});
}
function storePhoto_(id,value){
  if(typeof value!=='string'||value.length>Math.ceil(WL_MAX_PHOTO*4/3)+100)fail_('La foto supera los 8 MB.');
  const m=value.match(/^data:(image\/(jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if(!m)fail_('Usa una fotografía JPG, PNG, WebP o GIF.');
  let bytes;try{bytes=Utilities.base64Decode(m[3]);}catch(_){fail_('Fotografía no válida.')}
  if(!bytes.length||bytes.length>WL_MAX_PHOTO)fail_('La foto supera los 8 MB.');
  const folder=DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('WL_PHOTOS'));
  const f=folder.createFile(Utilities.newBlob(bytes,m[1],id+'-'+uid_()+'.'+(m[2]==='jpeg'?'jpg':m[2])));
  return f.getId();
}
function claim_(ss,me,q){
  const item=item_(ss,q.id);
  if(item.propietario_id===me.id)fail_('No puedes reservar ni comprar tu propio producto.');
  const current=rows_(ss,'Reservas').find(r=>r.producto_id===item.id);
  if(current&&current.comprador_id!==me.id)fail_('Otra persona ya lo ha reservado o comprado.');
  if(q.action==='cancel'){
    if(!current)fail_('No hay una reserva o compra tuya que cancelar.');
    sheet_(ss,'Reservas').deleteRow(current._row);
  } else{
    const data={producto_id:item.id,comprador_id:me.id,estado:q.action==='buy'||current?.estado==='Comprado'?'Comprado':'Reservado',actualizado:time_()};
    if(current)update_(ss,'Reservas',current,data);else insert_(ss,'Reservas',data);
  }
}
function item_(ss,id){
  const r=rows_(ss,'Productos').find(r=>r.id===id&&!active_(r.eliminado));
  if(!r)fail_('Producto no disponible.');return r;
}
function profile_(q){return {nombre:name_(q.name),...date_(q.day,q.month,false)};}
function name_(v){const s=txt_(v,45);if(!s)fail_('Introduce un nombre.');return s;}
function date_(day,month,required){
  const d=Number(day)||0,m=Number(month)||0;
  if(!d&&!m&&!required)return {dia:0,mes:0};
  if(!Number.isInteger(d)||!Number.isInteger(m)||m<1||m>12||d<1||d>new Date(2028,m,0).getDate())fail_('Fecha de cumpleaños no válida.');
  return {dia:d,mes:m};
}
function txt_(v,max){return typeof v==='string'?v.trim().slice(0,max):'';}
function validLink_(v){const s=txt_(v,2000);return /^https?:\/\/[^\s]+$/i.test(s)?s:'';}
function active_(v){return v===true||String(v).toLowerCase()==='true'||v===1;}
function validToken_(v){return typeof v==='string'&&/^[a-f0-9]{64}$/i.test(v)?v:'';}
function uid_(){return Utilities.getUuid().replace(/-/g,'').toLowerCase();}
function hash_(s){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8).map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');}
function time_(){return new Date().toISOString();}
function iso_(v){return v instanceof Date?v.toISOString():String(v||'');}
function numberOrNull_(v){if(v===''||v==null)return null;const n=Number(v);return Number.isFinite(n)&&n>=0?n:null;}
function fail_(msg,code){const e=new Error(msg);e.wishlist=true;e.code=code;throw e;}
function json_(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
function sheet_(ss,name){const s=ss.getSheetByName(name);if(!s)throw Error('Missing sheet');return s;}
function checkSchema_(ss){for(const [n,cols] of Object.entries(WL_SCHEMA)){const h=sheet_(ss,n).getRange(1,1,1,cols.length).getValues()[0];if(h.join('|')!==cols.join('|'))throw Error('Encabezados incorrectos: '+n);}}
function rows_(ss,n){
  const s=sheet_(ss,n),cols=WL_SCHEMA[n],last=s.getLastRow();
  if(last<2)return [];
  return s.getRange(2,1,last-1,cols.length).getValues().map((row,i)=>Object.assign({_row:i+2},Object.fromEntries(cols.map((c,j)=>[c,row[j]])))).filter(r=>r[cols[0]]!=='');
}
// Prevent user-entered values from being interpreted as spreadsheet formulas.
function cell_(v){return typeof v==='string'&&/^[=+@\-']/.test(v)?"'"+v:v??'';}
function insert_(ss,n,data){const s=sheet_(ss,n),cols=WL_SCHEMA[n];s.getRange(s.getLastRow()+1,1,1,cols.length).setValues([cols.map(c=>cell_(data[c]))]);}
function update_(ss,n,old,patch){
  const s=sheet_(ss,n),cols=WL_SCHEMA[n];
  // Only modify requested cells, leaving manually maintained offer fields intact.
  Object.keys(patch).forEach(k=>{const i=cols.indexOf(k);if(i>=0)s.getRange(old._row,i+1).setValue(cell_(patch[k]));});
}
