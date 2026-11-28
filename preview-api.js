// Browser-only preview transport. The Python application uses the HTTP API.
async function api(path, body) {
 const key='campus-desk-preview-v1';
 let db; try {db=JSON.parse(localStorage.getItem(key));}catch{}
 if(!db)db=structuredClone(PREVIEW_SEED);
 if(path==='bootstrap')return PREVIEW_CONFIG;
 const visible=t=>user.role==='coordinator'||t.requester===user.id||(user.role==='technician'&&t.technician===user.id);
 const project=t=>({...t,notes:user.role==='requester'?[]:user.role==='technician'?t.notes.filter(n=>n.kind==='work'):t.notes});
 if(path==='tickets'&&!body)return {tickets:db.tickets.filter(visible).map(project)};
 let t;
 const stamp=()=>new Date().toISOString();
 const event=message=>({at:stamp(),actor:user.name,message});
 if(path==='tickets') {
  if(user.role!=='requester')throw Error('Only requesters can submit requests.');
  t={...body,id:'IT-'+db.next_id++,priority:'Normal',status:'Submitted',technician:null,requester:user.id,created:stamp(),updated:stamp(),resolution:'',notes:[],activity:[event('Request submitted.')]};db.tickets.push(t);
 }else{
  t=db.tickets.find(t=>t.id===path.split('/').pop());if(!t||!visible(t))throw Error('Request unavailable.');
  if(body.action==='review'){
   if(user.role!=='coordinator'||['Resolved','Closed','Cancelled'].includes(t.status))throw Error('Review is not available.');
   if(!body.technician&&['In Progress','Waiting'].includes(t.status))throw Error('Active requests must have an assigned technician.');
   t.category=body.category;t.priority=body.priority;t.technician=body.technician||null;
   if(['Submitted','Reviewed','Assigned'].includes(t.status))t.status=t.technician?'Assigned':'Reviewed';
   t.activity.push(event('Classification, priority, and assignment updated.'));
  }else if(body.action==='status'){
   if(!statusOptions(t).includes(body.status))throw Error('This status change is not allowed.');
   if(body.status==='Resolved'&&!body.resolution?.trim())throw Error('Enter final resolution notes.');
   if(body.status==='In Progress'&&!t.technician)throw Error('Assign a technician before starting work.');
   if(body.status==='Resolved')t.resolution=body.resolution.trim();
   if(t.status==='Resolved'&&body.status==='In Progress')t.resolution='';
   t.activity.push(event(`Status changed from ${t.status} to ${body.status}.`));t.status=body.status;
  }else if(body.action==='note'){
   if(user.role==='requester'||['Closed','Cancelled'].includes(t.status))throw Error('Notes unavailable.');
   if(!body.text?.trim())throw Error('Enter a note.');
   t.notes.push({kind:user.role==='coordinator'?'internal':'work',text:body.text.trim(),author:user.name,at:stamp()});
  }else throw Error('Unknown action.');
  t.updated=stamp();
 }
 try{localStorage.setItem(key,JSON.stringify(db));}catch{throw Error('Browser storage is unavailable. Open the Python app for persistent storage.');}
 return {ticket:project(t)};
}
