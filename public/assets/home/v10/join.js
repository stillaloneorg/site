// Home's "Join the search": without this script it is a link to /take-part.
(()=>{
const join=document.getElementById('joinBtn'),panel=document.getElementById('joinPanel');
const set=open=>{panel.hidden=!open;join.setAttribute('aria-expanded',String(open));if(open)panel.scrollIntoView({block:'nearest'})};
join.setAttribute('role','button');join.setAttribute('aria-controls','joinPanel');set(false);
join.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();set(panel.hidden)});
join.addEventListener('keydown',e=>{if(e.key===' '){e.preventDefault();join.click()}});
document.addEventListener('keydown',e=>{
  // An open header menu closes first and keeps the focus.
  if(e.key!=='Escape'||panel.hidden||document.activeElement.closest('.site-header'))return;
  set(false);join.focus({preventScroll:true});
});
})();
