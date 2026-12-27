// "Send my AI agent to this case" opens the box with the line in place. Without this script both links reach it with :target.
(()=>{
const box=document.getElementById('pasteBox'),button=document.getElementById('sendBtn');
const set=open=>{box.hidden=!open;button.setAttribute('aria-expanded',String(open))};
button.setAttribute('role','button');button.setAttribute('aria-controls','pasteBox');set(location.hash==='#pasteBox');
button.addEventListener('keydown',e=>{if(e.key===' '){e.preventDefault();button.click()}});
document.addEventListener('click',e=>{
  const link=e.target.closest('a[href="#pasteBox"]');
  if(!link||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  if(link===button)return set(box.hidden);
  set(true);document.getElementById('send').scrollIntoView();button.focus({preventScroll:true});
});
})();
