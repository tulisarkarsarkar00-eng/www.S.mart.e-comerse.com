(() => {
 'use strict';
 const client=window.sMartSupabase, $=id=>document.getElementById(id);
 if(!client || !$('offer-form')) return;
 const msg=(t,err=false)=>{ $('offer-msg').textContent=t; $('offer-msg').style.color=err?'#b42318':''; };
 let products=[];
 async function loadProducts(){
  const {data,error}=await client.from('products').select('id,name,title').order('created_at',{ascending:false});
  if(error) throw error; products=data||[];
  $('offer-product').innerHTML='<option value="">Select a product</option>'+products.map(p=>`<option value="${p.id}">${esc(p.name||p.title||'Product')}</option>`).join('');
 }
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function reset(){ $('offer-form').reset();$('offer-id').value='';$('offer-active').checked=true;$('offer-save').textContent='Save offer'; }
 async function uploadImage(file){
  if(!file) return null;
  if(file.size>6*1024*1024) throw new Error('Image must be 6 MB or smaller.');
  const ext=(file.name.split('.').pop()||'webp').toLowerCase().replace(/[^a-z0-9]/g,'');
  const path=`${crypto.randomUUID()}.${ext}`;
  const {error}=await client.storage.from('offer-banners').upload(path,file,{upsert:false,contentType:file.type});
  if(error) throw error;
  const {data}=client.storage.from('offer-banners').getPublicUrl(path);
  return data.publicUrl;
 }
 async function refresh(){
  $('offer-list').innerHTML='<p class="empty">Loading offers…</p>';
  const {data,error}=await client.from('offers').select('*,products(name,title)').order('created_at',{ascending:false});
  if(error){$('offer-list').textContent=error.message;return;}
  $('offer-list').innerHTML=(data||[]).map(o=>`<article class="offer-admin-item">
   ${o.image_url?`<img src="${esc(o.image_url)}" alt="">`:'<div></div>'}
   <div><h4>${esc(o.title)}</h4><p>${esc(o.discount_text)} · ${esc(o.products?.name||o.products?.title||'Product')}</p><p>Expires: ${esc(o.expires_on)} · ${o.is_active?'Active':'Disabled'}</p></div>
   <div class="offer-admin-actions"><button data-edit="${o.id}">Edit</button><button data-toggle="${o.id}">${o.is_active?'Disable':'Enable'}</button><button data-delete="${o.id}">Delete</button><button data-send="${o.id}">Send notification</button></div>
  </article>`).join('')||'<p class="empty">No offers yet.</p>';
 }
 $('offer-form').addEventListener('submit',async e=>{
  e.preventDefault();msg('Saving…');
  try{
   const id=$('offer-id').value, file=$('offer-image').files[0];
   const old=id?await client.from('offers').select('image_url').eq('id',id).maybeSingle():{data:null};
   const image_url=file?await uploadImage(file):(old.data?.image_url||null);
   const payload={title:$('offer-title').value.trim(),discount_text:$('offer-discount').value.trim(),message:$('offer-message').value.trim(),image_url,product_id:$('offer-product').value,expires_on:$('offer-expiry').value,is_active:$('offer-active').checked};
   const result=id?await client.from('offers').update(payload).eq('id',id):await client.from('offers').insert(payload);
   if(result.error) throw result.error;
   msg('Offer saved.');reset();await refresh();
  }catch(err){msg(err.message||'Could not save offer.',true);}
 });
 $('offer-reset').addEventListener('click',reset);$('offer-refresh').addEventListener('click',refresh);
 $('offer-list').addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;const id=b.dataset.edit||b.dataset.toggle||b.dataset.delete||b.dataset.send;
  try{
   if(b.dataset.edit){
    const {data,error}=await client.from('offers').select('*').eq('id',id).single();if(error)throw error;
    $('offer-id').value=data.id;$('offer-title').value=data.title;$('offer-discount').value=data.discount_text;$('offer-message').value=data.message;$('offer-product').value=data.product_id;$('offer-expiry').value=data.expires_on;$('offer-active').checked=data.is_active;$('offer-save').textContent='Update offer';
   }else if(b.dataset.toggle){
    const {data}=await client.from('offers').select('is_active').eq('id',id).single();
    const {error}=await client.from('offers').update({is_active:!data.is_active}).eq('id',id);if(error)throw error;await refresh();
   }else if(b.dataset.delete){
    if(!confirm('Delete this offer?'))return;const {error}=await client.from('offers').delete().eq('id',id);if(error)throw error;await refresh();
   }else if(b.dataset.send){
    const {data,error}=await client.functions.invoke('send-offer-notification',{body:{offer_id:id}});if(error)throw error;
    alert(`Notification request completed. Sent: ${data?.sent??0}, failed: ${data?.failed??0}`);
   }
  }catch(err){alert(err.message||'Action failed');}
 });
 (async()=>{try{await loadProducts();await refresh();}catch(e){msg(e.message,true);}})();
})();