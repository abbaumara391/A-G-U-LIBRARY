(() => {
"use strict";
const book=window.BOOK;
const nav=document.getElementById("nav"), content=document.getElementById("content");
let currentTerm=0,currentLesson=0;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function renderNav(){
 nav.innerHTML="";
 book.terms.forEach((term,ti)=>{
  const h=document.createElement("h3");h.textContent=term.name;h.style.cssText="font-size:13px;color:#15945b;margin:16px 0 6px";nav.append(h);
  term.lessons.forEach((lesson,li)=>{
   const b=document.createElement("button");b.textContent=(li+1)+". "+lesson[0];b.className=ti===currentTerm&&li===currentLesson?"active":"";
   b.onclick=()=>{currentTerm=ti;currentLesson=li;renderNav();renderLesson()};nav.append(b);
  });
 });
}
function renderLesson(){
 const term=book.terms[currentTerm],l=term.lessons[currentLesson];
 content.innerHTML=`<div class="meta"><span class="pill">JSS 1</span><span class="pill">${esc(term.name)}</span><span class="pill">Lesson ${currentLesson+1} of 12</span></div>
 <h2>${esc(l[0])}</h2><p>${esc(book.intro)}</p>
 <section class="lesson"><h3>Learning explanation</h3><p>${esc(l[1])}</p>
 <h4>Learning objectives</h4><p>By the end of this lesson, you should be able to: ${esc(l[2])}</p>
 <h4>Class activity</h4><p>${esc(l[3])}</p>
 <h4>Evaluation questions</h4><div class="question">${esc(l[4])}</div>
 <h4>Class assignment</h4><p>${esc(l[5])}</p></section>
 <div class="controls"><button id="prev" class="secondary" ${currentTerm===0&&currentLesson===0?"disabled":""}>← Previous lesson</button><button id="next">${currentTerm===2&&currentLesson===11?"Finish course":"Next lesson →"}</button></div>`;
 document.getElementById("prev").onclick=()=>move(-1);
 document.getElementById("next").onclick=()=>move(1);
}
function move(step){
 let t=currentTerm,l=currentLesson+step;
 if(l<0){t--;l=11} if(l>11){t++;l=0}
 if(t<0||t>2){content.innerHTML='<h2>Well done!</h2><p>You have reached the end of the JSS 1 English Studies lesson sequence. Review your notes and complete all assignments.</p>';return}
 currentTerm=t;currentLesson=l;renderNav();renderLesson();window.scrollTo({top:0,behavior:"smooth"});
}
renderNav();renderLesson();
})();