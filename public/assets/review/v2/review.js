(()=>{
const d=document,$=(s,r=d)=>r.querySelector(s),$$=s=>[...d.querySelectorAll(s)];
const W=5000,ids=['#rv','#hp','#mp'],wait=ms=>new Promise(f=>setTimeout(f,ms));
let pend=[],busy,served=Date.now(),undo,undoAt=0;
const rv=()=>$('#rv'),grab=doc=>ids.map(i=>$(i,doc)),op=()=>{try{return $(':popover-open');}catch(e){}};
const put=n=>{grab(d).forEach((o,i)=>o&&n[i]&&o.replaceWith(n[i]));init();};
const url=u=>{u=new URL(u,location);u.searchParams.delete('held');for(const h of pend)u.searchParams.append('held',h.s);return u;};
const page=async(u,o)=>{const r=await fetch(u,o);if(!r.ok)throw 0;return Document.parseHTMLUnsafe(await r.text());};
function toast(t,f){
undo=f;undoAt=Date.now();
$('#toast').innerHTML=`<div class="toast">${t}${f ? '<button type="button" id="undo">Undo <kbd>U</kbd></button><i></i>' : ''}</div>`;
}
const back=(r,old)=>{old&&put(old);r.removeAttribute('data-pick');r.classList.remove('out');$('.reading',rv())?.focus();toast(r.dataset.undone);};
async function swap(p){
const n=grab(await p);
if(!n[0])throw 0;
const old=grab(d);old[0].classList.add('out');await wait(260);
put(n);served=Date.now();$('.reading',n[0])?.focus();
return old;
}
async function fix(doc){
try{doc=doc||await page(url(rv().dataset.u));for(const e of $$('[data-f]')){const n=$(`[data-f="${e.dataset.f}"]`,doc);n&&e.replaceWith(n);}}catch(e){}
}
async function send(h){
pend=pend.filter(x=>x!=h);clearTimeout(h.t);
h.f.delay.value=5;
if(h.fb)return h.f.go=1,h.f.requestSubmit(h.b);
for(const i of[0,1])try{
const doc=await page(h.f.action,{method:'POST',body:new FormData(h.f,h.b),keepalive:true}),t=$('#toast [data-refused]',doc);
if(t)toast(t.innerHTML),fix();
return;
}catch(e){}
toast(rv().dataset.lost);fix();
}
const flush=()=>pend.slice().forEach(send);
function zoom(x,y){
const s=$('#scan');if(!s)return;
const on=s.classList.toggle('zoomed'),b=s.getBoundingClientRect();
$('#zoom').ariaPressed=on;
if(on)x==null?s.scrollTo((s.scrollWidth-b.width)/2,(s.scrollHeight-b.height)*parseFloat(s.style.getPropertyValue('--f'))):s.scrollTo((x-b.left)*2-b.width/2,(y-b.top)*2-b.height/2);
}
function init(){
for(const a of $$('#take a'))a.tabIndex=a.ariaCurrent=='true'?0:-1;
const s=$('#scan');if(s&&innerWidth<821)s.scrollLeft=(s.scrollWidth-s.clientWidth)/2;
}
d.addEventListener('submit',e=>{
const b=e.submitter,f=e.target,r=rv();
if(f.go||b?.name!='answer')return;
e.preventDefault();if(busy)return;busy=1;
const h={f,b,s:Math.round((Date.now()-served)/1000)},sk=$('#skip',r).href;
r.dataset.pick=b.value;pend.push(h);h.t=setTimeout(()=>send(h),W);
const nx=page(url(sk));
setTimeout(async()=>{
toast(b.dataset.t,()=>(h.old||h.fb)&&pend.at(-1)==h&&(pend.pop(),clearTimeout(h.t),back(r,h.old)));
try{h.old=await swap(nx);}catch(x){h.fb=1;}
busy=0;
},b.value<'c'?400:120);
});
d.addEventListener('click',async e=>{
const t=e.target,a=t.closest?.('a[href]'),i=t.closest?.('#ins-i,#ins-q');
if(i){
const x=$('#text'),s=x.selectionStart,n=x.selectionEnd,q=i.id=='ins-q';
x.setRangeText(q?'[?'+x.value.slice(s,n)+'?]':'[illegible]',s,n,'end');q&&s==n&&x.setSelectionRange(s+2,s+2);x.focus();
}
if(t.closest?.('#zoom'))return e.preventDefault(),zoom();
if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;
if(a.id=='chg'){e.preventDefault();op()?.hidePopover();const c=$('#take [aria-current=true]');c?.scrollIntoView({block:'center'});return c?.focus();}
if(a.id=='skip'){
e.preventDefault();if(busy)return;busy=1;
const r=rv();
try{const old=await swap(page(url(a.href)));toast(a.dataset.t,()=>back(r,old));}catch(x){location=a.href;}
return busy=0;
}
if(a.getAttribute('href')[0]!='#')flush();
});
d.addEventListener('dblclick',e=>e.target.closest?.('#scan')&&zoom(e.clientX,e.clientY));
d.addEventListener('change',e=>e.target.id=='neither'&&e.target.checked&&$('#text').focus());
d.addEventListener('reset',()=>setTimeout(()=>$('#neither').focus()));
addEventListener('pagehide',()=>{pend.forEach(h=>clearTimeout(h.t));pend=[];});
d.addEventListener('keydown',e=>{
const k=e.key,t=e.target,x=k.toLowerCase(),l=$$('#take a'),j=l.indexOf(t);
if(k=='Enter'&&(e.ctrlKey||e.metaKey)&&t.id=='text')return e.preventDefault(),$('[value=text]',rv()).click();
if(k=='Escape'&&$('#neither:checked')&&!op())return $('#decide').reset();
if(e.ctrlKey||e.metaKey||e.altKey||t.matches('textarea,select,[type=text]')||op())return;
if(j>=0&&/Arrow/.test(k))return e.preventDefault(),l[(j+(/Down|Right/.test(k)?1:l.length-1))%l.length].focus();
if(x=='u')return Date.now()-undoAt<W&&undo&&undo();
const el=$(`[aria-keyshortcuts="${CSS.escape(k)}" i]`);if(el)e.preventDefault(),el.click();
});
d.documentElement.classList.add('js');init();
})();
