(()=>{
const d=document,$=(s,r=d)=>r.querySelector(s),$$=s=>[...d.querySelectorAll(s)];
const W=5000,ids=['#rv','#hp','#mp'],w=ms=>new Promise(f=>setTimeout(f,ms));
let H=[],B,S=Date.now(),undo,A=0;
const rv=()=>$('#rv'),g=doc=>ids.map(i=>$(i,doc)),op=()=>{try{return $(':popover-open');}catch(e){}};
const p=n=>{g(d).forEach((o,i)=>o&&n[i]&&o.replaceWith(n[i]));I();};
const url=u=>{u=new URL(u,location);u.searchParams.delete('held');for(const h of H)u.searchParams.append('held',h.s);return u;};
const page=async(u,o)=>{const r=await fetch(u,o);if(!r.ok)throw 0;return r.status==204?null:Document.parseHTMLUnsafe(await r.text());};
const un=()=>Date.now()-A<W&&undo&&undo();
function toast(t,f){
undo=f;A=Date.now();
$('#toast').innerHTML=`<div class="toast">${t}${f ? '<button type="button" id="undo">Undo <kbd>U</kbd></button><i></i>' : ''}</div>`;
}
const back=(r,old)=>{old&&p(old);r.removeAttribute('data-pick');r.classList.remove('out');$('.reading',rv())?.focus({preventScroll:true});toast(r.dataset.undone);};
async function n(v){
const n=g(await v);
if(!n[0])throw 0;
const old=g(d);old[0].classList.add('out');await w(260);
p(n);S=Date.now();$('.reading',n[0])?.focus({preventScroll:true});
return old;
}
async function F(doc){
try{doc=doc||await page(url(rv().dataset.u));for(const e of $$('[data-f]')){const n=$(`[data-f="${e.dataset.f}"]`,doc);n&&e.replaceWith(n);}}catch(e){}
}
async function E(h){
H=H.filter(x=>x!=h);clearTimeout(h.t);
h.f.delay.value=Math.min(5,Math.round((Date.now()-h.a)/1000));
if(h.fb)return h.f.go=1,h.f.requestSubmit(h.b);
for(const i of[0,1])try{
const doc=await page(h.f.action,{method:'POST',body:new FormData(h.f,h.b),keepalive:true}),t=doc&&$('#toast [data-refused]',doc);
if(t)toast(t.innerHTML),F();
if(t||!doc)return;throw 0;
}catch(e){}
toast(rv().dataset.lost);F();
}
const f=()=>H.slice().forEach(E);
function zoom(x,y){
const s=$('#scan');if(!s)return;
const i=$('img',s),r=i.getBoundingClientRect(),X=x==null?.5:(x-r.left)/r.width,Y=x==null?.07+.86*s.style.getPropertyValue('--f'):(y-r.top)/r.height,on=s.classList.toggle('zoomed');
$('#zoom').ariaPressed=on;
if(on){const u=i.dataset.full;if(u){delete i.dataset.full;const n=new Image();n.onload=()=>i.src=u;n.src=u;}}
on?s.scrollTo(X*s.scrollWidth-s.clientWidth/2,Y*s.scrollHeight-s.clientHeight/2):s.scrollTo(0,0);
}
function I(){
for(const a of $$('#take a'))a.tabIndex=a.ariaCurrent=='true'?0:-1;
}
d.addEventListener('submit',e=>{
const b=e.submitter,f=e.target,r=rv();
if(f.go||b?.name!='answer')return;
e.preventDefault();if(B)return;B=1;undo=0;
const h={f,b,a:Date.now(),s:Math.round((Date.now()-S)/1000)},sk=$('#skip',r).href;
r.dataset.pick=b.value;H.push(h);h.t=setTimeout(()=>E(h),W);
const nx=page(url(sk));
setTimeout(async()=>{
toast(b.dataset.t,()=>(h.old||h.fb)&&H.at(-1)==h&&(H.pop(),clearTimeout(h.t),back(r,h.old)));
try{h.old=await n(nx);}catch(x){h.fb=1;}
B=0;
},b.value<'c'?400:120);
});
d.addEventListener('click',async e=>{
const t=e.target,a=t.closest?.('a[href]'),i=t.closest?.('#ins-i,#ins-q');
if(t.closest?.('#undo'))return un();
if(i){
const x=$('#text'),s=x.selectionStart,n=x.selectionEnd,q=i.id=='ins-q';
x.setRangeText(q?'[?'+x.value.slice(s,n)+'?]':'[illegible]',s,n,'end');q&&s==n&&x.setSelectionRange(s+2,s+2);x.focus();
}
if(t.closest?.('#zoom'))return e.preventDefault(),zoom();
if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;
if(a.id=='chg'){e.preventDefault();op()?.hidePopover();const c=$('#take [aria-current=true]');c?.scrollIntoView({block:'center'});return c?.focus();}
if(a.id=='skip'){
e.preventDefault();if(B)return;B=1;
const r=rv();
try{const old=await n(page(url(a.href)));toast(a.dataset.t,()=>back(r,old));}catch(x){location=a.href;}
return B=0;
}
if(!/^(#|mailto:)/.test(a.getAttribute('href')))f();
});
d.addEventListener('dblclick',e=>e.target.closest?.('#scan')&&zoom(e.clientX,e.clientY));
d.addEventListener('change',e=>e.target.id=='neither'&&e.target.checked&&$('#text').focus());
d.addEventListener('reset',()=>setTimeout(()=>$('#neither').focus()));
addEventListener('pagehide',()=>{H.forEach(h=>clearTimeout(h.t));H=[];});
d.addEventListener('keydown',e=>{
const k=e.key,t=e.target,x=k.toLowerCase(),l=$$('#take a'),j=l.indexOf(t);
if(location.hash=='#disputes'&&x!='u')return;
if(k=='Enter'&&(e.ctrlKey||e.metaKey)&&t.id=='text')return e.preventDefault(),$('[value=text]',rv()).click();
if(k=='Escape'&&$('#neither:checked')&&!op())return $('#decide').reset();
if(e.ctrlKey||e.metaKey||e.altKey||t.matches('textarea,select,[type=text]')||op())return;
if(j>=0&&/Arrow/.test(k))return e.preventDefault(),l[(j+(/Down|Right/.test(k)?1:l.length-1))%l.length].focus();
if(x=='u')return un();
const el=$(`[aria-keyshortcuts="${CSS.escape(k)}" i]`);if(el)e.preventDefault(),el.click();
});
d.documentElement.classList.add('js');I();$('#stage')?.scrollIntoView({behavior:'instant'});scrollTo({left:0,behavior:'instant'});
})();
