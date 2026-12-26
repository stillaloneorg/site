(()=>{
const d=document,$=(s,r=d)=>r.querySelector(s),$$=s=>[...d.querySelectorAll(s)];
const W=5000,w=ms=>new Promise(f=>setTimeout(f,ms));
let H=[],B,S=Date.now(),undo,A=0,K;
const rv=()=>$('#rv'),op=()=>{try{return $(':popover-open');}catch(e){}};
function center(){
const s=$('#scan');
if(s)s.scrollLeft=(s.scrollWidth-s.clientWidth)/2;
}
const p=n=>{rv().replaceWith(n);center();};
const url=u=>{u=new URL(u,location);u.searchParams.delete('held');for(const h of H)u.searchParams.append('held',h.s);return u;};
const page=async(u,o)=>{const r=await fetch(u,o);if(!r.ok)throw 0;return r.status==204?null:Document.parseHTMLUnsafe(await r.text());};
const live=()=>undo&&Date.now()-A<W,un=()=>live()&&undo();
// Late news of an older answer stands beside the newer answer's Undo.
function toast(t,f,late){
if(!late||!live())$('#toast>:not(.late)')?.remove();
if(!late)undo=f,A=Date.now();
const n=d.createElement('div');
n.className=late?'toast late':'toast';n.role='status';
n.innerHTML=t+(f?'<button type="button" id="undo">Undo <kbd>U</kbd></button><i></i>':'');
$('#toast').append(n);
late&&setTimeout(()=>n.remove(),W);
}
const back=(r,old)=>{old&&p(old);r.removeAttribute('data-pick');r.classList.remove('out');$('.reading',rv())?.focus({preventScroll:true});toast(r.dataset.undone);};
async function n(v,h){
const n=(await v)?.querySelector('#rv');
if(!n?.dataset.u)throw 0;
const old=rv();
if(h&&!H.includes(h))return;
old.classList.add('out');await w(170);
if(h&&!H.includes(h))return;
p(n);S=Date.now();$('.reading',n)?.focus({preventScroll:true});
return old;
}
async function F(doc){
try{doc=doc||await page(url(rv().dataset.u));for(const e of $$('[data-f]')){const n=$(`[data-f="${e.dataset.f}"]`,doc);n&&e.replaceWith(n);}}catch(e){}
}
async function E(h){
H=H.filter(x=>x!=h);clearTimeout(h.t);if(undo==h.u)undo=0,$('#undo')?.remove();
h.f.delay.value=Math.min(5,Math.round((Date.now()-h.a)/1000));
if(!h.old&&rv()===h.r&&h.f.delay.value==5){
if(h.b.value=='text')h.f.text.value=h.d.get('text');
return h.f.go=1,h.f.requestSubmit(h.b);
}
h.d.set('delay',h.f.delay.value);
for(const i of[0,1])try{
const doc=await page(h.f.action,{method:'POST',body:h.d,keepalive:true}),t=doc&&$('#toast [data-refused]',doc);
if(t)toast(t.innerHTML,0,1),F();
if(t||!doc)return;throw 0;
}catch(e){}
toast(rv().dataset.lost,0,1);F();
}
const flush=()=>Promise.all(H.slice().map(E));
function move(step,y){
const box=$('.split'),{line,count}=box.dataset,n=+count,
i=Math.max(1,Math.min(n,y==null?+(box.dataset.at||line)+step:y*n+.5)),delta=+Math.abs(i-line).toFixed(2);
box.dataset.at=i;
box.style.setProperty('--f',(i-.5)/n);
$('#offset').textContent=delta?'moved '+delta+' line'+(delta==1?'':'s')+' from the estimate':'at the estimate';
}
function zoom(){
const s=$('#scan'),i=$('img',s),on=s.classList.toggle('zoomed');
$('#zoom').ariaPressed=on;
center();
if(on&&i.dataset.full){
const n=new Image();
n.onload=()=>i.src=n.src;
n.src=i.dataset.full;delete i.dataset.full;
}
}
d.addEventListener('submit',e=>{
const b=e.submitter,f=e.target,r=rv();
if(f.go)return;
// Another form leaves the page, so held answers go first.
if(b?.name!='answer')return void flush();
const x=f.text;
if(b.value=='text'&&!x.value.trim())return e.preventDefault(),x.value='',x.required=true,x.reportValidity(),x.required=false;
e.preventDefault();if(B||r.dataset.pick)return;B=1;undo=0;
const h={f,b,r,d:new FormData(f,b),a:Date.now(),s:Math.round((Date.now()-S)/1000)},sk=$('#skip',r).href;
r.dataset.pick=b.value;H.push(h);h.t=setTimeout(()=>E(h),W);
const nx=page(url(sk)).catch(()=>null);
toast(b.dataset.t,h.u=()=>H.at(-1)==h&&(H.pop(),clearTimeout(h.t),back(r,h.old)));
setTimeout(async()=>{
try{h.old=await n(nx,h);}catch{}
B=0;
},150);
});
d.addEventListener('click',async e=>{
const t=e.target,a=t.closest?.('a[href]'),i=t.closest?.('#ins-i,#ins-q');
if(t.closest?.('#undo'))return un();
if(i){
const x=$('#text'),s=x.selectionStart,n=x.selectionEnd,q=i.id=='ins-q';
x.setRangeText(q?'[?'+x.value.slice(s,n)+'?]':'[illegible]',s,n,'end');q&&s==n&&x.setSelectionRange(s+2,s+2);x.focus();
}
if(t.closest('#zoom'))return zoom();
const m=t.closest('[data-mv]'),paper=t.closest('.paper');
if(m)return move(+m.dataset.mv);
if(paper){const r=paper.getBoundingClientRect();return move(0,(e.clientY-r.top)/r.height);}
if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;
if(a.matches('.theme-btn')){
e.preventDefault();
const root=d.documentElement,dark=root.dataset.theme!='dark';
root.dataset.theme=dark?'dark':'light';
a.ariaLabel=dark?'Light theme':'Dark theme';
d.cookie='theme='+root.dataset.theme+'; Path=/; Max-Age=31536000; SameSite=Lax; Secure';
return;
}
if(a.id=='skip'||a.id=='find'){
e.preventDefault();if(B||rv().dataset.pick)return;B=1;undo=0;
const r=rv();
try{const old=await n(page(url(a.href)));toast(a.dataset.t,()=>back(r,old));}catch(x){location=a.href;}
return B=0;
}
if(H.length&&!/^(#|mailto:)/.test(a.getAttribute('href'))){
if(a.target=='_blank')return flush();
e.preventDefault();await flush();location=a.href;
}
});

d.addEventListener('change',e=>e.target.id=='neither'&&e.target.checked&&$('#text').focus());
d.addEventListener('reset',()=>setTimeout(()=>$('#neither').focus()));
addEventListener('pagehide',()=>{H.forEach(h=>clearTimeout(h.t));H=[];});
d.addEventListener('keydown',e=>{
const k=e.key,t=e.target,x=k.toLowerCase(),box=t.matches('textarea,select,[type=text]');
// A held key answers one line: it neither presses the next line's focused button nor types in a box it opened.
if(!e.repeat)K=box;
else if(!(K&&box)&&!/^Arrow/.test(k))return(box||k=='Enter')&&e.preventDefault();
if(k=='Escape'&&$('#scan.zoomed')&&!op())return zoom();
if(k=='Enter'&&(e.ctrlKey||e.metaKey)&&t.id=='text')return e.preventDefault(),$('[value=text]',rv()).click();
if(k=='Escape'&&$('#neither:checked')&&!op())return $('#decide').reset();
if(e.ctrlKey||e.metaKey||e.altKey||box||op()||t.type=='radio'&&/^Arrow/.test(k))return;
if(x=='u')return un();
const el=$(`[aria-keyshortcuts="${CSS.escape(k)}" i]`);if(el)e.preventDefault(),el.click();
});
d.documentElement.classList.add('js');center();
})();
