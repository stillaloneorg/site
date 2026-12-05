document.querySelectorAll('[data-copy-line]').forEach(b=>b.style.visibility='visible');
document.addEventListener('click',async e=>{
 const a=e.target.closest('a[data-film]');
 if(a){if(e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();const f=document.createElement('iframe');f.title=a.dataset.title;f.className=a.className;f.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';f.allowFullscreen=true;f.src='https://www.youtube-nocookie.com/embed/'+a.dataset.film+'?autoplay=1';a.replaceWith(f);f.focus()}
 const b=e.target.closest('[data-copy-line]');if(!b)return;
 const t=document.querySelector('[data-copy-text]'),s=document.getElementById('copyLive'),l=b.querySelector('[data-copy-label]');
 try{await navigator.clipboard.writeText(t.textContent);clearTimeout(b.copyTimer);b.classList.remove('is-done');void b.offsetWidth;b.classList.add('is-done');l.textContent=b.dataset.copied;if(b.dataset.copyIcon)b.title=b.ariaLabel=b.dataset.copied;s.textContent='Line copied';b.copyTimer=setTimeout(()=>{b.classList.remove('is-done');l.textContent=b.dataset.copy;if(b.dataset.copyIcon){b.title=b.dataset.copyIcon;b.ariaLabel='Copy the line'}s.textContent=''},2000)}catch{const r=document.createRange(),v=document.getSelection();r.selectNodeContents(t);v.removeAllRanges();v.addRange(r);s.textContent='Select the line and copy it.'}
});
