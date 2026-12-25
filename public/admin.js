const $=id=>document.getElementById(id);
async function api(url,opts={}){const r=await fetch(url,opts);const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Request failed");return d}
async function show(){
 const me=await api("/api/admin/me");$("login").hidden=me.loggedIn;$("dashboard").hidden=!me.loggedIn;if(me.loggedIn){await loadAdmissions();await loadAdminGallery()}
}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();try{await api("/api/admin/login",{method:"POST",body:new URLSearchParams(new FormData(e.target))});$("loginStatus").textContent="";e.target.reset();await show()}catch(err){$("loginStatus").textContent=err.message}});
$("logout").onclick=async()=>{await api("/api/admin/logout",{method:"POST"});await show()};
async function loadAdmissions(){const rows=await api("/api/admin/admissions");if(!rows.length){$("admissions").textContent="No admission applications yet.";return}
 $("admissions").innerHTML=`<table class="admin-table"><thead><tr><th>Student</th><th>Parent</th><th>Class</th><th>Phone</th><th>Address</th><th>Photo</th><th></th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.student_name)}</td><td>${esc(x.father_name)}<br>${esc(x.mother_name||"")}</td><td>${esc(x.class_name)}</td><td>${esc(x.phone)}</td><td>${esc(x.address)}</td><td>${x.photo_url?`<a href="${x.photo_url}" target="_blank">View</a>`:"—"}</td><td><button class="danger" data-del="${x.id}">Delete</button></td></tr>`).join("")}</tbody></table>`;
 document.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{if(confirm("Delete this application permanently?")){await api("/api/admin/admissions/"+b.dataset.del,{method:"DELETE"});await loadAdmissions()}});
}
async function loadAdminGallery(){const rows=await api("/api/gallery");$("adminGallery").innerHTML=rows.map(x=>`<figure><img src="${x.url}" alt="" style="width:100%;height:130px;object-fit:cover"><figcaption>${esc(x.caption||"")}</figcaption><button class="danger" data-photo="${x.id}">Delete</button></figure>`).join("");document.querySelectorAll("[data-photo]").forEach(b=>b.onclick=async()=>{if(confirm("Delete this photo?")){await api("/api/admin/gallery/"+b.dataset.photo,{method:"DELETE"});await loadAdminGallery()}})}
$("galleryForm").onsubmit=async e=>{e.preventDefault();try{await api("/api/admin/gallery",{method:"POST",body:new FormData(e.target)});$("galleryStatus").textContent="Photo uploaded.";e.target.reset();await loadAdminGallery()}catch(err){$("galleryStatus").textContent=err.message}};
$("passwordForm").onsubmit=async e=>{e.preventDefault();try{await api("/api/admin/password",{method:"POST",body:new URLSearchParams(new FormData(e.target))});$("passwordStatus").textContent="Password changed.";e.target.reset()}catch(err){$("passwordStatus").textContent=err.message}};
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
show().catch(e=>{$("loginStatus").textContent=e.message});
