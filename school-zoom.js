// Anchor the same map location under the pointer, even if the viewport gains scrollbars.
function bindSchoolZoom(canvas,pane,menu,render){
 const stops=Array.from(menu.options,o=>Number(o.value));
 const min=Math.min(...stops),max=Math.max(...stops);
 const custom=new Option('', '');custom.hidden=true;menu.add(custom);
 function zoom(value,x,y){
  const before=canvas.getBoundingClientRect();
  if(!before.width||!before.height)return;
  const u=(x-before.left)/before.width,v=(y-before.top)/before.height;
  if(!stops.includes(value)){custom.value=String(value);custom.textContent=Math.round(value*100)+'%'}
  menu.value=String(value);
  render(value);
  const after=canvas.getBoundingClientRect();
  pane.scrollLeft+=after.left+u*after.width-x;
  pane.scrollTop+=after.top+v*after.height-y;
 }
 menu.onchange=()=>{
  const b=pane.getBoundingClientRect();
  zoom(+menu.value,b.left+pane.clientWidth/2,b.top+pane.clientHeight/2);
 };
 canvas.addEventListener('wheel',e=>{
  if(!e.deltaY||e.ctrlKey||e.metaKey)return;
  const prev=+menu.value;
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?pane.clientHeight:1);
  const next=Math.min(max,Math.max(min,Math.round(prev*Math.exp(Math.max(-.32,Math.min(.32,-delta*.0016)))*1000)/1000));
  if(prev===next){if(prev!==min&&prev!==max)e.preventDefault();return}
  e.preventDefault();
  zoom(next,e.clientX,e.clientY);
 },{passive:false});
 canvas.title='마우스 휠로 확대·축소';
}