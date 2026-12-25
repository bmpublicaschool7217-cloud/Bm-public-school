let hindi=false;
document.getElementById("lang").addEventListener("click",()=>{
 hindi=!hindi; document.getElementById("lang").textContent=hindi?"English":"हिंदी";
 document.querySelectorAll("[data-en]").forEach(el=>el.textContent=hindi?el.dataset.hi:el.dataset.en);
});
document.getElementById("year").textContent=new Date().getFullYear();
async function loadGallery(){
 const grid=document.getElementById("galleryGrid");
 try{const r=await fetch("/api/gallery");const items=await r.json();
 grid.innerHTML=items.length?items.map(x=>`<figure class="gallery-card"><img loading="lazy" src="${x.url}" alt="School gallery photo"><figcaption>${escapeHtml(x.caption||"B.M Public School")}</figcaption></figure>`).join(""):"<p>Gallery photos coming soon. / फोटो जल्द जोड़ी जाएँगी।</p>";
 }catch{grid.textContent="Gallery is temporarily unavailable."}
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
document.getElementById("admissionForm").addEventListener("submit",async e=>{
 e.preventDefault();const form=e.currentTarget, status=document.getElementById("formStatus");
 status.textContent="Submitting… / जमा हो रहा है…";
 try{const r=await fetch("/api/admissions",{method:"POST",body:new FormData(form)});const d=await r.json();
 if(!r.ok)throw new Error(d.error||"Submission failed");
 form.reset();status.textContent="Thank you! Form submitted successfully. Reference: BM-"+d.id+" / धन्यवाद! फॉर्म सफलतापूर्वक जमा हो गया।";
 }catch(err){status.textContent=err.message}
});
loadGallery();