'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let config, user, tickets = [], selected = null, currentView = 'requests';
const initials = name => name.split(' ').map(n => n[0]).join('').slice(0, 2);
const person = id => config.users.find(u => u.id === id)?.name || 'Unassigned';
const date = value => new Date(value).toLocaleDateString(undefined, {month:'short',day:'numeric'});
const badge = status => `<span class="badge s-${status.replaceAll(' ','-')}">${esc(status)}</span>`;
const priority = p => `<span class="priority p-${esc(p)}"><i></i>${esc(p)}</span>`;
const options = (values, selectedValue) => values.map(v => `<option value="${esc(typeof v === 'string' ? v : v.id)}" ${(typeof v === 'string' ? v : v.id) === selectedValue ? 'selected' : ''}>${esc(typeof v === 'string' ? v : v.name)}</option>`).join('');
let toastTimer;
function toast(message, error=false) { $('#toast').textContent=message; $('#toast').className='toast'+(error?' error':''); $('#toast').hidden=false; clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('#toast').hidden=true,5000); }
async function api(path, body) {
  const response=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Demo-User':user?.id || ''},...(body?{body:JSON.stringify(body)}:{})});
  const result=await response.json(); if(!response.ok) throw Error(result.error || 'Request failed.'); return result;
}
async function refresh() { tickets=(await api('tickets')).tickets; render(); }
function filtered() {
 const query=$('#search').value.trim().toLowerCase();
 return tickets.filter(t=>(!query || [t.id,t.title,t.description,t.building,t.room,person(t.requester),person(t.technician)].join(' ').toLowerCase().includes(query)) && (!$('#status-filter').value || t.status===$('#status-filter').value) && (!$('#category-filter').value || t.category===$('#category-filter').value) && (!$('#priority-filter').value || t.priority===$('#priority-filter').value) && (!$('#requester-filter').value || t.requester===$('#requester-filter').value) && (!$('#technician-filter').value || (t.technician || 'unassigned')===$('#technician-filter').value)).sort((a,b)=>b.updated.localeCompare(a.updated)||b.id.localeCompare(a.id));
}
function statCards() {
 const active=tickets.filter(t=>!['Resolved','Closed','Cancelled'].includes(t.status));
 const values=[['Open requests',active.length,'Awaiting review or resolution','▤'],['Needs review',tickets.filter(t=>t.status==='Submitted').length,'Ready for coordinator review','◷'],['In progress',tickets.filter(t=>t.status==='In Progress').length,'Currently being worked on','◴'],['Resolved & closed',tickets.filter(t=>['Resolved','Closed'].includes(t.status)).length,'Technology back on track','✓']];
 return values.map(([label,value,caption,icon])=>`<article class="stat"><div class="stat-label">${label}</div><span class="stat-icon">${icon}</span><div class="stat-value">${value.toString().padStart(2,'0')}</div><div class="stat-caption">${caption}</div></article>`).join('');
}
function render() {
 $('#user-name').textContent=user.name; $('#user-role').textContent=user.role[0].toUpperCase()+user.role.slice(1)+' · Switch user'; $('.avatar').textContent=initials(user.name);
 $('#new-request').hidden=user.role!=='requester'; $('[data-view="summary"]').hidden=user.role!=='coordinator';
 $('#list-heading').innerHTML=(user.role==='coordinator'?'All requests':user.role==='technician'?'Assigned to me':'My requests')+' <span class="count-chip">'+tickets.length+'</span>';
 $('#list-caption').textContent=user.role==='requester'?'Your issues, updates, and resolutions in one place.':'A clear view of what needs attention.';
 $('#stats').innerHTML=statCards(); $('#nav-count').textContent=tickets.filter(t=>!['Closed','Cancelled','Resolved'].includes(t.status)).length;
 const rows=filtered();
 $('#ticket-rows').innerHTML=rows.length?rows.map(t=>`<tr><td><button class="ticket-link" data-ticket="${t.id}"><div class="ticket-id">${t.id}</div><div class="ticket-title">${esc(t.title)}</div></button></td><td class="location">${esc(t.building)}<small>Room ${esc(t.room)}</small></td><td>${badge(t.status)}</td><td>${priority(t.priority)}</td><td>${t.technician?`<span class="person"><span class="mini-avatar">${initials(person(t.technician))}</span>${esc(person(t.technician))}</span>`:'<span class="unassigned">Unassigned</span>'}</td><td class="date">${date(t.updated)}</td></tr>`).join(''):'<tr><td colspan="6" class="empty">No requests match this view. Try clearing your filters.</td></tr>';
 $('#result-count').textContent=`Showing ${rows.length} of ${tickets.length} requests`;
 document.querySelectorAll('[data-ticket]').forEach(b=>b.onclick=()=>openTicket(b.dataset.ticket));
 renderSummary(); if(user.role!=='coordinator' && currentView==='summary') setView('requests');
}
function renderSummary() {
 if(user.role!=='coordinator'){ $('#summary-view').innerHTML=''; return; }
 const group=(title,values,key)=>`<article class="summary-card"><h2>${title}</h2>${values.map(v=>{const count=tickets.filter(t=>(t[key] || 'unassigned')===v.id).length;return `<div class="bar-label"><span>${esc(v.name)}</span><strong>${count}</strong></div><div class="bar"><span style="width:${tickets.length?count/tickets.length*100:0}%"></span></div>`;}).join('')}</article>`;
 $('#summary-view').innerHTML=`<div class="stats">${statCards()}</div><div class="summary-grid">${group('Requests by category',config.categories.map(v=>({id:v,name:v})),'category')}${group('Requests by priority',config.priorities.map(v=>({id:v,name:v})),'priority')}${group('Requests by technician',[...config.users.filter(u=>u.role==='technician'),{id:'unassigned',name:'Unassigned'}],'technician')}${group('Request lifecycle',Object.keys(config.transitions).map(v=>({id:v,name:v})),'status')}</div>`;
}
function setView(view) { currentView=view; for(const v of ['requests','summary','guide']) $(`#${v}-view`).hidden=view!==v; document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view)); const title={requests:'Service requests',summary:'Activity summary',guide:'Workflow guide'}[view]; $('#page-label').textContent=title; $('#heading').textContent=title; $('#subtitle').textContent={requests:'Keep campus connected. Manage every request from start to resolution.',summary:'Understand the workload and see where support is needed.',guide:'A clear path from the first report to a working solution.'}[view]; }
function statusOptions(t) {
 let allowed=config.transitions[t.status];
 if(user.role==='requester') allowed=[...(['Submitted','Reviewed','Assigned'].includes(t.status)?['Cancelled']:[]),...(t.status==='Resolved'?['Closed','In Progress']:[])];
 if(user.role==='technician') allowed=allowed.filter(s=>['In Progress','Waiting','Resolved'].includes(s));
 return allowed.filter(s=>!['Reviewed','Assigned'].includes(s));
}
function openTicket(id) {
 selected=id; const t=tickets.find(t=>t.id===id); if(!t)return;
 const statuses=statusOptions(t); const closed=['Closed','Cancelled'].includes(t.status);
 $('#detail-content').innerHTML=`<div class="modal-header"><div><div class="eyebrow">${t.id} · ${esc(t.category)}</div><h2 class="detail-title">${esc(t.title)}</h2></div><button class="icon-button" data-close="detail-dialog" aria-label="Close">×</button></div><div class="detail-meta">${badge(t.status)}${priority(t.priority)}</div><div class="detail-facts"><div><small>REQUESTER</small><strong>${esc(person(t.requester))}</strong></div><div><small>LOCATION</small><strong>${esc(t.building)}, ${esc(t.room)}</strong></div><div><small>TECHNICIAN</small><strong>${esc(person(t.technician))}</strong></div><div><small>COMPUTER</small><strong>${esc(t.computer || 'Not specified')}</strong></div><div><small>REQUESTED URGENCY</small><strong>${esc(t.urgency)}</strong></div><div><small>SUBMITTED</small><strong>${date(t.created)}</strong></div></div><section class="detail-section"><h3>Issue description</h3><p>${esc(t.description)}</p></section>${t.resolution?`<section class="detail-section"><h3>Resolution</h3><p class="resolution">${esc(t.resolution)}</p></section>`:''}
 ${user.role==='coordinator' && !closed && t.status!=='Resolved'?`<section class="detail-section"><h3>Review & assignment</h3><form id="review-form"><div class="form-grid"><label>Category<select name="category">${options(config.categories,t.category)}</select></label><label>Priority<select name="priority">${options(config.priorities,t.priority)}</select></label><label>Technician<select name="technician"><option value="">Unassigned</option>${options(config.users.filter(u=>u.role==='technician'),t.technician)}</select></label></div><button class="primary">Save review & assignment</button></form></section>`:''}
 ${statuses.length?`<section class="detail-section"><h3>Update status</h3><form id="status-form"><label>Next stage<select name="status" id="next-status">${options(statuses)}</select></label><label id="resolution-label" hidden>Final resolution notes<textarea name="resolution" rows="3" maxlength="4000" placeholder="Describe the fix and how it was verified."></textarea></label><button class="primary">Update status</button></form></section>`:''}
 ${user.role!=='requester'?`<section class="detail-section"><h3>${user.role==='coordinator'?'Staff notes':'Technician work notes'}</h3><p class="field-help">${user.role==='coordinator'?'Coordinator notes are private to coordinators. Technician work notes are shared with staff.':'Work notes are visible to assigned technicians and coordinators.'}</p>${t.notes.map(n=>`<div class="note"><small>${esc(n.author)} · ${n.kind==='internal'?'Coordinator internal':'Technician work'} · ${date(n.at)}</small><p>${esc(n.text)}</p></div>`).join('') || '<p>No staff notes yet.</p>'}${!closed?`<form id="note-form"><label>${user.role==='coordinator'?'New internal note':'New work note'}<textarea name="text" required maxlength="4000" rows="3"></textarea></label><button class="secondary">Add note</button></form>`:''}</section>`:''}
 <section class="detail-section"><h3>Activity history</h3>${[...t.activity].reverse().map(a=>`<div class="activity">${esc(a.message)}<small>${esc(a.actor)} · ${new Date(a.at).toLocaleString()}</small></div>`).join('')}</section>`;
 bindClose();
 for(const [form,action] of [['review-form','review'],['status-form','status'],['note-form','note']]) { const f=$('#'+form); if(f)f.onsubmit=async e=>{e.preventDefault();await submit(f,async()=>{await api('tickets/'+id,{action,...Object.fromEntries(new FormData(f))});await refresh();openTicket(id);toast(action==='note'?'Note added.':'Request updated.');});}; }
 const next=$('#next-status'); if(next){next.onchange=()=>{const resolving=next.value==='Resolved';$('#resolution-label').hidden=!resolving;$('#resolution-label textarea').required=resolving;};next.onchange();}
 if(!$('#detail-dialog').open)$('#detail-dialog').showModal();
}
function bindClose(){ document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$('#'+b.dataset.close).close()); }
async function submit(form,action){const buttons=form.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);try{await action();}catch(e){toast(e.message,true);}finally{buttons.forEach(b=>b.disabled=false);}}
function roleUsers(){const role=$('#role-select').value;$('#user-select').innerHTML=options(config.users.filter(u=>u.role===role),user?.id);}
function switchUser(){ $('#role-select').value=user.role;roleUsers();$('#user-dialog').showModal(); }
function clearFilters(){ for(const id of ['search','status-filter','category-filter','priority-filter','requester-filter','technician-filter'])$('#'+id).value=''; }
$('#user-form').onsubmit=async e=>{e.preventDefault();await submit(e.target,async()=>{const previous=user;user=config.users.find(u=>u.id===$('#user-select').value);try{await refresh();try{localStorage.setItem('campus-desk-user',user.id);}catch{}clearFilters();setView('requests');render();$('#user-dialog').close();}catch(e){user=previous;throw e;}});};
$('#request-form').onsubmit=async e=>{e.preventDefault();await submit(e.target,async()=>{const result=await api('tickets',Object.fromEntries(new FormData(e.target)));e.target.reset();$('#request-dialog').close();clearFilters();setView('requests');await refresh();toast('Request '+result.ticket.id+' submitted.');openTicket(result.ticket.id);});};
$('#new-request').onclick=()=>$('#request-dialog').showModal();$('#identity').onclick=switchUser;$('#switch-role').onclick=switchUser;$('#role-select').onchange=roleUsers;
for(const id of ['search','status-filter','category-filter','priority-filter','requester-filter','technician-filter'])$('#'+id).addEventListener(id==='search'?'input':'change',render);
$('#more-filters').onclick=()=>$('#people-filters').hidden=!$('#people-filters').hidden;$('#clear-filters').onclick=()=>{clearFilters();render();};
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
$('.brand').onclick = event => { event.preventDefault(); setView('requests'); window.scrollTo({top:0,behavior:'auto'}); };
$('#export').onclick=()=>{const rows=[['ID','Title','Building','Room','Category','Status','Priority','Requester','Technician','Resolution'],...filtered().map(t=>[t.id,t.title,t.building,t.room,t.category,t.status,t.priority,person(t.requester),person(t.technician),t.resolution])];const csv=rows.map(r=>r.map(v=>'"'+String(/^[=+@\-\t\r]/.test(String(v))?"'"+v:v).replaceAll('"','""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='campus-desk-requests.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Filtered requests exported.');};
async function init(){try{config=await api('bootstrap');let saved;try{saved=localStorage.getItem('campus-desk-user');}catch{}user=config.users.find(u=>u.id===saved)||config.users[0];$('#status-filter').insertAdjacentHTML('beforeend',options(Object.keys(config.transitions)));$('#category-filter').insertAdjacentHTML('beforeend',options(config.categories));$('#priority-filter').insertAdjacentHTML('beforeend',options(config.priorities));$('#requester-filter').insertAdjacentHTML('beforeend',options(config.users.filter(u=>u.role==='requester')));$('#technician-filter').insertAdjacentHTML('beforeend',options(config.users.filter(u=>u.role==='technician')));$('#new-category').innerHTML=options(config.categories);$('#new-urgency').innerHTML=options(config.priorities,'Normal');$('#workflow').innerHTML=['Submitted','Reviewed','Assigned','In Progress','Waiting','Resolved','Closed'].map(s=>`<span>${s}</span>`).join('');bindClose();await refresh();}catch(e){toast('Unable to load the workspace. '+e.message,true);$('#ticket-rows').innerHTML='<tr><td colspan="6" class="empty">The local server is unavailable. Restart it and reload this page.</td></tr>';}}
init();

// Motion is decorative; all actions stay usable with reduced motion enabled.
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
$('#hero-guide').onclick = () => { setView('guide'); $('#guide-view').scrollIntoView({behavior:motionPreference.matches?'auto':'smooth',block:'start'}); };
if ('IntersectionObserver' in window && !motionPreference.matches) {
 document.body.classList.add('motion-ready');
 const revealObserver = new IntersectionObserver(entries => entries.forEach(entry => {
  if (entry.isIntersecting) {entry.target.classList.add('is-visible');revealObserver.unobserve(entry.target);}
 }), {threshold:0.08});
 document.querySelectorAll('.request-panel,.guide-card,.bottom-note,footer').forEach(el => {el.classList.add('reveal');revealObserver.observe(el);});
}
let scrollPending=false;
window.addEventListener('scroll',()=>{
 if(scrollPending)return;scrollPending=true;
 requestAnimationFrame(()=>{document.body.classList.toggle('scrolled',window.scrollY>20);if(!motionPreference.matches) $('.hero-art').style.setProperty('--hero-scroll',Math.min(window.scrollY*.12,35)+'px');scrollPending=false;});
},{passive:true});

const immersiveHero = $('.campus-hero');
$('.hero-art').insertAdjacentHTML('beforeend','<div class="scene-floor"></div>'+Array.from({length:12},(_,i)=>`<i class="scene-particle" style="left:${12+(i*19)%78}%;top:${25+(i*13)%65}%;animation-delay:-${i*1.3}s"></i>`).join(''));
immersiveHero.insertAdjacentHTML('beforeend','<div class="scene-caption">BUILT FOR CAMPUS LIFE <span>Ideas deserve less interruption.</span></div><div class="scene-scroll" aria-hidden="true"></div>');
if(window.matchMedia('(hover: hover) and (pointer: fine)').matches){
 immersiveHero.addEventListener('pointermove',e=>{
  if(motionPreference.matches)return;
  const rect=immersiveHero.getBoundingClientRect();
  immersiveHero.style.setProperty('--pointer-x',((e.clientX-rect.left)/rect.width-.5)*24+'px');
  immersiveHero.style.setProperty('--pointer-y',((e.clientY-rect.top)/rect.height-.5)*18+'px');
 });
 immersiveHero.addEventListener('pointerleave',()=>{immersiveHero.style.setProperty('--pointer-x','0px');immersiveHero.style.setProperty('--pointer-y','0px');});
}
