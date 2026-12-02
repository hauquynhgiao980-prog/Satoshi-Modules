// Shared Satoshi GM director, independent of map content. Foundry VTT 13.
const MOD="satoshi-fx";
const providers=new Map();
const tabs=[["maps","КАРТЫ"],["effects","ЭФФЕКТЫ"],["sounds","ЗВУКИ"],["events","СОБЫТИЯ"],["setup","КОМПЛЕКТ"]];
let panel=null,refreshTimer=null;
function requireGM(){if(!game.user?.isGM)throw Error("Пульт доступен только мастеру");}
function el(tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!=null)node.textContent=text;return node;}
export function registerProvider(p){
  if(!p||typeof p.id!=="string"||!p.title||typeof p.render!=="function"||typeof p.bind!=="function"||typeof p.matches!=="function")throw Error("Invalid Satoshi map provider");
  if(providers.has(p.id))throw Error("Duplicate Satoshi map provider: "+p.id);
  providers.set(p.id,p);refreshDirector();
}
export function refreshDirector(){
  if(!panel?.rendered)return;
  clearTimeout(refreshTimer);
  refreshTimer=setTimeout(()=>{if(panel?.rendered)panel.render({force:true}).catch(e=>console.warn(MOD,e));},70);
}
class Director extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS={id:"satoshi-director-panel",classes:["satoshi-director"],window:{title:"Мастерская Сатоши · Пульт мастера",resizable:true},position:{width:1180,height:720},tag:"div"};
  providerId=null;tab="maps";scrolls=new Map();shown=null;
  select(id){if(!providers.has(id))throw Error("Неизвестный комплект: "+id);this.providerId=id;}
  async _renderHTML(){
    requireGM();
    const root=el("div","sd-root"),head=el("div","sd-head"),brand=el("div","sd-brand");
    brand.append(el("div","sd-kicker","SATOSHI WORKSHOP  /  РЕЖИССУРА"),el("h2","sd-title","ПУЛЬТ МАСТЕРА"));
    head.append(brand);
    const list=[...providers.values()].sort((a,b)=>a.title.localeCompare(b.title,"ru"));
    if(!providers.has(this.providerId))this.providerId=list.find(p=>p.matches(globalThis.canvas?.scene))?.id??list[0]?.id??null;
    const provider=providers.get(this.providerId);
    if(!provider){root.append(head,el("p","sd-hint","Нет подключённых комплектов. Установите и активируйте модуль карты Мастерской Сатоши."));return root;}
    const field=el("label","sd-select"),label=el("span",null,"КОМПЛЕКТ"),select=el("select");select.dataset.sdProvider="1";
    for(const p of list){const opt=el("option",null,p.title);opt.value=p.id;opt.selected=p.id===provider.id;select.append(opt);}
    field.append(label,select);head.append(field);root.append(head);
    const nav=el("nav","sd-tabs");
    for(const [id,title] of tabs){const b=el("button",this.tab===id?"sd-tab is-active":"sd-tab",title);b.type="button";b.dataset.sdTab=id;b.setAttribute("aria-pressed",String(this.tab===id));nav.append(b);}
    root.append(nav);
    const body=el("div","sd-content");
    try{const content=await provider.render(this.tab);if(content instanceof HTMLElement)body.append(content);else throw Error("Provider returned no content");}
    catch(e){console.error(MOD,e);body.append(el("p","sd-hint","Ошибка раздела: "+e.message));}
    root.append(body);root.append(el("footer","sd-foot","F7 — открыть / закрыть  ·  Изменения применяются к выбранной сцене  ·  Пульт виден только мастеру"));return root;
  }
  _replaceHTML(result,content){
    const old=content.querySelector(".sd-content");if(old&&this.shown)this.scrolls.set(this.shown,old.scrollTop);
    content.replaceChildren(result);this.shown=this.providerId+":"+this.tab;
    const next=content.querySelector(".sd-content");if(next)next.scrollTop=this.scrolls.get(this.shown)??0;
  }
  _onRender(context,options){
    super._onRender(context,options);
    const root=this.element.querySelector(".sd-root");if(!root)return;
    const select=root.querySelector("[data-sd-provider]");
    select?.addEventListener("change",()=>{this.select(select.value);this.tab="maps";refreshDirector();});
    for(const b of root.querySelectorAll("[data-sd-tab]"))b.addEventListener("click",()=>{this.tab=b.dataset.sdTab;refreshDirector();});
    const body=root.querySelector(".sd-content");if(body)providers.get(this.providerId)?.bind(body);
  }
}
export function openDirector(id,tab){
  requireGM();panel??=new Director();if(id)panel.select(id);if(tabs.some(t=>t[0]===tab))panel.tab=tab;
  const position={width:Math.min(1180,window.innerWidth-32),height:Math.min(720,window.innerHeight-48)};
  panel.render(panel.rendered?{force:true}:{force:true,position}).catch(e=>ui.notifications.error(e.message));return panel;
}
function toggle(){requireGM();if(panel?.rendered)return panel.close();return openDirector();}
Hooks.once("setup",()=>{
  const mod=game.modules.get(MOD);if(!mod?.api)throw Error("Satoshi FX API missing");
  mod.api.director={version:"0.2.1",registerProvider,open:openDirector,toggle,refresh:refreshDirector,providers:()=>[...providers.values()].map(({id,title})=>({id,title}))};
});
Hooks.once("init",()=>{
  game.keybindings.register(MOD,"director",{name:"Satoshi · Пульт мастера",hint:"Открыть или закрыть общий пульт. F8 остаётся для Непреклонного.",editable:[{key:"F7"}],restricted:true,onDown:()=>{if(!game.user?.isGM)return false;toggle();return true;}});
});
for(const hook of ["canvasReady","createScene","deleteScene","updateScene"])Hooks.on(hook,()=>{if(game.user?.isGM)refreshDirector();});
