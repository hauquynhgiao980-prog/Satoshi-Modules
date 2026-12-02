// Satoshi Clearing 0.1.1 alpha. Foundry VTT 13 / PIXI 7. Independent scene module.
(function clearingModule(){
  "use strict";
  const MOD="satoshi-clearing", FX="satoshi-fx", DIR="satoshi-assets/clearing", W=2544,H=1904;
  const backgrounds=["day","night"].flatMap(m=>["empty","unlit","lit"].map(c=>m+"_"+c+".png"));
  const movies=["fire_day.mp4","fire_night.mp4",...["day","night"].flatMap(m=>["enter","idle","exit"].map(p=>"fox_"+p+"_"+m+".mp4"))];
  const effects=[
    ["canopies","Кроны / ветер"],["ground-mist","Туман"],["fallen-leaves","Летящие листья"],["day-dust","Пыль в воздухе"],["fire-glow","Свечение огня"],["campfire-sparks","Искры"],["night-fireflies","Светлячки"],["woodland-moth","Мотылёк"],
    ["clouds","Тени облаков"],["moonlight","Лунные лучи"],["smoke","Дым костра"],["rain","Дождь"]
  ];
  const builtin=[
    ["campfire","Костёр","loop",.55],["crickets","Сверчки","loop",.30],["forest","Лесной фон","loop",.28],["morning","Утренние птицы","loop",.32],["rain","Дождь","loop",.45],["wind","Ветер","loop",.20],
    ["wolf","Волк","nature",.60],["owl","Сова","nature",.45],["fox","Крик лисы","nature",.38],["raven","Ворон","nature",.48],["wings","Взмах крыльев","nature",.42],["rustle","Шорох листвы","nature",.45],["twig","Хруст ветки","nature",.55],
    ["thunder_close","Близкий гром","weather",.65],["thunder_roll","Раскат грома","weather",.52],["thunder_far","Далёкий гром","weather",.40],["tree","Скрип дерева","weather",.45],["gust","Порыв ветра","weather",.43],
    ["steps","Шаги по листве","story",.55],["steps_dry","Сухие шаги","story",.50],["sobbing","Женский плач","story",.45],["undead","Орда нежити","story",.55],["bones","Треск костей","story",.52],["whisper","Шёпот","story",.45],["ghost","Голос призрака","story",.48],["ghost_female","Призрачный шёпот","story",.45]
  ].map(([id,label,group,volume])=>({id,label,group,volume,path:DIR+"/"+id+(group==="loop"?".ogg":".mp3")}));
  const knownFiles=[...backgrounds,...movies,...builtin.map(s=>s.path.split("/").pop())];
  const defaultFx={"canopies":true,"ground-mist":false,"fallen-leaves":false,"day-dust":true,"fire-glow":true,"campfire-sparks":true,"night-fireflies":true,"woodland-moth":false,clouds:false,moonlight:false,smoke:true,rain:false};
  const clamp=(n,lo=0,hi=1)=>Number.isFinite(Number(n))?Math.max(lo,Math.min(hi,Number(n))):lo;
  const now=()=>Number(game.time?.serverTime)||Date.now();
  const route=path=>foundry.utils.getRoute(path);
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const managed=s=>!!s?.getFlag(MOD,"managed");
  const currentScene=()=>globalThis.canvas?.ready?canvas.scene:null;
  const safePath=p=>typeof p==="string"&&p.length<512&&!p.includes("..")&&!/^(?:[a-z]+:|\/\/)/i.test(p)&&/\.(ogg|mp3|wav|flac|m4a|opus|webm)$/i.test(p);
  function sounds(scene,customOverride){
    const custom=customOverride??scene?.getFlag(MOD,"customSounds")??[];
    return [...builtin,...(Array.isArray(custom)?custom:[]).filter(s=>s&&/^custom_[A-Za-z0-9]+$/.test(s.id)&&safePath(s.path)&&["loop","custom"].includes(s.group)).slice(0,40).map(s=>({id:s.id,label:String(s.label).slice(0,120),path:s.path,group:s.group,volume:clamp(s.volume??.4)}))];
  }
  function stateFor(scene,raw,customOverride){
    const v=raw??scene?.getFlag(MOD,"state")??{};
    const fx=Object.fromEntries(effects.map(([id])=>[id,typeof v.fx?.[id]==="boolean"?v.fx[id]:defaultFx[id]]));
    const audio=Object.fromEntries(sounds(scene,customOverride).map(d=>[d.id,{on:d.group==="loop"&&Boolean(v.audio?.[d.id]?.on??(d.id==="forest")),volume:clamp(v.audio?.[d.id]?.volume??d.volume)}]));
    const mood=v.mood==="night"?"night":"day",camp=["empty","unlit","lit"].includes(v.camp)?v.camp:"empty";
    return {mood,camp,fx,audio,wind:clamp(v.wind??.25),direction:clamp(v.direction??35,0,360),fog:clamp(v.fog??.3),rain:clamp(v.rain??.45),fireVideo:camp==="lit"&&Boolean(v.fireVideo),fox:!!v.fox,foxSince:Number(v.foxSince)||0,autoNature:!!v.autoNature,autoThunder:!!v.autoThunder};
  }
  const presets={
    day:{label:"День",mood:"day",wind:.25,fog:.25,rain:0,fx:{...defaultFx},loops:["forest"],autoNature:false,autoThunder:false},
    night:{label:"Ночь",mood:"night",wind:.15,fog:.24,rain:0,fx:{...defaultFx,"day-dust":false,"ground-mist":true,moonlight:true},loops:["crickets"],autoNature:false,autoThunder:false},
    rain:{label:"Дождь",wind:.4,fog:.35,rain:.45,fx:{...defaultFx,"day-dust":false,"night-fireflies":false,"ground-mist":true,rain:true,clouds:true},loops:["rain","wind"],autoNature:false,autoThunder:false},
    storm:{label:"Гроза",wind:.85,fog:.35,rain:.9,fx:{...defaultFx,"day-dust":false,"night-fireflies":false,"ground-mist":true,rain:true,clouds:true},loops:["rain","wind"],autoNature:false,autoThunder:true},
    dread:{label:"Тревога",mood:"night",wind:.08,fog:.68,rain:0,fx:{...defaultFx,"day-dust":false,"night-fireflies":false,"woodland-moth":false,"ground-mist":true,moonlight:true},loops:[],autoNature:false,autoThunder:false}
  };
  let fxPreset=null,panel=null,busy=false,assetInfo=null,runtime=null;
  const lastEvents=new Map();
  let nextNature=0,nextThunder=0;
  function notify(e){console.error(MOD,e);ui.notifications.error("Поляна: "+(e?.message??e));}
  function requireGM(){if(!game.user?.isGM)throw Error("Только мастер");}
  function requireScene(){requireGM();const s=currentScene();if(!managed(s))throw Error("Откройте сцену «Поляна трёх троп»");if(s.width!==W||s.height!==H)throw Error("Размер сцены должен быть 2544 × 1904");return s;}
  function fp(){return foundry.applications.apps.FilePicker;}
  async function ensureAssetDirectory(){
    const picker=fp();
    for(const [parent,name] of [["","satoshi-assets"],["satoshi-assets","clearing"]]){
      const path=parent?parent+"/"+name:name;
      const exists=async()=>{
        const r=await picker.browse("data",parent);
        if(!Array.isArray(r?.dirs))throw Error("Cannot inspect folder "+parent);
        return r.dirs.some(p=>String(p).split("/").filter(Boolean).pop()===name);
      };
      if(await exists())continue;
      try{await picker.createDirectory("data",path);}catch(error){if(!(await exists()))throw error;}
      if(!(await exists()))throw Error("Cannot create asset folder "+path);
    }
  }
  async function checkAssets(){
    requireGM();
    await ensureAssetDirectory();
    const res=await fp().browse("data",DIR);
    const names=new Set((res.files??[]).map(p=>decodeURIComponent(p.split("/").pop())));
    assetInfo={count:knownFiles.filter(p=>names.has(p)).length,total:knownFiles.length,missing:knownFiles.filter(p=>!names.has(p)),names};
    return assetInfo;
  }
  async function uploadPack(files){
    requireGM();
    let info=await checkAssets(),n=0;
    for(const f of files){
      if(!knownFiles.includes(f.name)||info.names.has(f.name))continue;
      if(panel?.rendered){const status=panel.element.querySelector("[data-upload-status]");if(status)status.textContent="Загрузка: "+f.name;}
      const result=await fp().upload("data",DIR,f,{}, {notify:false});
      if(!result||result.error||result.status==="error")throw Error("Не удалось загрузить "+f.name);
      info.names.add(f.name);n++;
    }
    await checkAssets();
    ui.notifications.info("Поляна: загружено "+n+" файлов; готово "+assetInfo.count+"/"+assetInfo.total);
    return assetInfo;
  }
  async function getFx(){
    const api=game.modules.get(FX)?.api;
    if(!game.modules.get(FX)?.active||!api)throw Error("Включите модуль Satoshi FX");
    fxPreset??=await api.getPreset("clearing");
    return {api,preset:fxPreset};
  }
  async function fxConfig(state){
    const {api,preset}=await getFx();
    const p={...preset,effects:preset.effects.filter(e=>state.fx[e.id])};
    const errors=api.validate(p);if(errors.length)throw Error(errors.join("; "));
    return {preset:p,state:{mood:state.mood,wind:state.wind,direction:state.direction,fog:state.fog,fire:state.camp==="lit",wildlife:true}};
  }
  async function syncAmbient(scene,state,customOverride){
    const defs=sounds(scene,customOverride).filter(d=>d.group==="loop");
    const existing=[...scene.sounds].filter(d=>d.getFlag(MOD,"managed"));
    const byId=new Map(existing.map(d=>[d.getFlag(MOD,"key"),d]));
    const dim=scene.dimensions,ox=dim.sceneX??0,oy=dim.sceneY??0;
    const distance=Number(scene.grid.distance)||5,size=Number(scene.grid.size)||100;
    const create=[],update=[],remove=existing.filter(d=>!defs.some(s=>s.id===d.getFlag(MOD,"key"))).map(d=>d.id);
    for(const d of defs){
      const on=state.audio[d.id]?.on??false,old=byId.get(d.id);
      if(!old&&!on)continue;
      const isFire=d.id==="campfire";
      const data={path:d.path,x:ox+(isFire?1192:W/2),y:oy+(isFire?1008:H/2),radius:(isFire?780:Math.hypot(W,H))*distance/size,repeat:true,volume:state.audio[d.id]?.volume??d.volume,walls:false,easing:isFire,hidden:!on,flags:{[MOD]:{managed:true,key:d.id}}};
      if(old){
        if(old.hidden!==data.hidden||old.volume!==data.volume||old.path!==data.path||old.x!==data.x||old.y!==data.y||Math.abs(old.radius-data.radius)>.01)update.push({_id:old.id,...data});
      }else create.push(data);
    }
    if(remove.length)await scene.deleteEmbeddedDocuments("AmbientSound",remove);
    if(update.length)await scene.updateEmbeddedDocuments("AmbientSound",update);
    if(create.length)await scene.createEmbeddedDocuments("AmbientSound",create);
  }
  async function commit(raw,{scene=requireScene(),event=null,customSounds=null}={}){
    requireGM();
    if(!managed(scene)||scene.width!==W||scene.height!==H)throw Error("Неуправляемая сцена");
    const prev=stateFor(scene),state=stateFor(scene,raw,customSounds??undefined);
    if(state.fox!==prev.fox)state.foxSince=now();
    const config=await fxConfig(state);
    const changes={["flags."+MOD+".state"]:state,["flags."+FX+".config"]:config};
    const bg=DIR+"/"+state.mood+"_"+state.camp+".png";
    if(scene.background.src!==bg)changes["background.src"]=bg;
    if(event)changes["flags."+MOD+".event"]=event;
    if(customSounds!==null)changes["flags."+MOD+".customSounds"]=customSounds;
    await scene.update(changes);
    await syncAmbient(scene,state,customSounds??undefined);
    return state;
  }
  function eventData(kind,key=null,delay=0){return {id:foundry.utils.randomID(),kind,key,delay,at:now()};}
  async function trigger(key,kind="sound",delay=0){
    const scene=requireScene();
    if(key!==null&&!sounds(scene).some(d=>d.id===key&&d.group!=="loop"))throw Error("Неизвестный звук");
    await scene.setFlag(MOD,"event",eventData(kind,key,delay));
  }
  async function preset(name){
    const p=presets[name];if(!p)throw Error("Неизвестный пресет");
    const scene=requireScene(),s=stateFor(scene);
    s.mood=p.mood??s.mood;s.wind=p.wind;s.fog=p.fog;s.rain=p.rain;s.fx={...p.fx};s.autoNature=p.autoNature;s.autoThunder=p.autoThunder;
    for(const d of sounds(scene).filter(d=>d.group==="loop"))s.audio[d.id].on=p.loops.includes(d.id)||(d.id==="campfire"&&s.camp==="lit"&&name!=="dread");
    if(name==="storm"||name==="rain"){s.fox=false;s.fx.smoke=false;}
    return commit(s);
  }
  async function createOrOpen(){
    requireGM();
    const existing=game.scenes.find(managed);
    if(existing){await existing.view();return existing;}
    const info=await checkAssets();
    if(info.missing.length)throw Error("Сначала загрузите комплект: отсутствует "+info.missing.length+" файлов");
    const s=stateFor(null),config=await fxConfig(s);
    const scene=await Scene.create({name:"Поляна трёх троп",width:W,height:H,padding:0,background:{src:DIR+"/day_empty.png"},grid:{type:0,size:100,distance:5,units:"ft"},tokenVision:false,flags:{[MOD]:{managed:true,state:s,customSounds:[]},[FX]:{config}}});
    await scene.view();
    await syncAmbient(scene,s);
    return scene;
  }
  // Video textures use the exact source crop positions. The gradient is a mask, not a rescaled map.
  class VideoSlot{
    constructor(parent,file,rect,loop,onEnd,onReady,onError){
      this.parent=parent;this.rect=rect;this.disposed=false;
      this.node=new PIXI.Container();this.node.eventMode="none";parent.addChild(this.node);
      const v=this.video=document.createElement("video");v.muted=true;v.defaultMuted=true;v.playsInline=true;v.loop=loop;v.preload="auto";v.crossOrigin="anonymous";
      v.onloadeddata=()=>{
        if(this.disposed||this.texture)return;
        try{
          const [x,y,w,h,feather]=rect;
          if(v.videoWidth!==w||v.videoHeight!==h)throw Error("Неверный размер "+file+": "+v.videoWidth+"×"+v.videoHeight);
          this.texture=PIXI.Texture.from(v,{resourceOptions:{autoPlay:false,updateFPS:24}});
          const sprite=new PIXI.Sprite(this.texture);sprite.position.set(x,y);sprite.width=w;sprite.height=h;this.node.addChild(sprite);
          const c=document.createElement("canvas");c.width=128;c.height=128;
          const g=c.getContext("2d"),im=g.createImageData(128,128);
          for(let j=0;j<128;j++)for(let i=0;i<128;i++){const dist=Math.min(i*w/127,(127-i)*w/127,j*h/127,(127-j)*h/127);const a=clamp(dist/feather);const k=(j*128+i)*4;im.data[k]=im.data[k+1]=im.data[k+2]=255;im.data[k+3]=Math.round(255*a*a*(3-2*a));}
          g.putImageData(im,0,0);this.maskTexture=PIXI.Texture.from(c);
          const mask=new PIXI.Sprite(this.maskTexture);mask.position.set(x,y);mask.width=w;mask.height=h;this.node.addChild(mask);sprite.mask=mask;
          v.play().then(()=>{if(!this.disposed)onReady?.();}).catch(error=>{if(!this.disposed){console.warn(MOD,file,error);onError?.(error);}});
        }catch(error){console.error(MOD,error);onError?.(error);}
      };
      v.onended=()=>{if(!this.disposed)onEnd?.();};
      v.onerror=()=>{if(!this.disposed){console.warn(MOD,"Video load error",file,v.error);onError?.(v.error);}};
      v.src=route(DIR+"/"+file);v.load();
    }
    destroy(){if(this.disposed)return;this.disposed=true;const v=this.video;v.onloadeddata=v.onended=v.onerror=null;v.pause();try{this.node.parent?.removeChild(this.node);this.node.destroy({children:true});this.texture?.destroy(true);this.maskTexture?.destroy(true);}catch(e){console.warn(MOD,e);}v.removeAttribute("src");v.load();}
  }
  const vertex=[
    "precision highp float; attribute vec2 aVertexPosition; attribute vec2 aUvs; uniform mat3 translationMatrix; uniform mat3 projectionMatrix; varying vec2 vUv;",
    "void main(){vUv=aUvs;gl_Position=vec4((projectionMatrix*translationMatrix*vec3(aVertexPosition,1.0)).xy,0.0,1.0);}"
  ].join("\n");
  const weather=[
    "precision mediump float; varying vec2 vUv; uniform float uTime; uniform float uRain; uniform float uCloud; uniform float uMoon; uniform float uSmoke; uniform float uFlash; uniform float uWind; uniform vec2 uDir;",
    "float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*4375.1);}",
    "float noise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);}",
    "vec4 over(vec4 a,vec4 b){return b+a*(1.-b.a);}",
    "void main(){vec2 p=vUv*vec2(2544.,1904.);float t=uTime;vec4 outc=vec4(0.);",
    "float c=smoothstep(.35,.8,noise(vUv*4.-uDir*t*.022))*.18*uCloud;outc=over(outc,vec4(vec3(.015,.025,.04)*c,c));",
    "float ray=pow(max(0.,sin((p.x+p.y*.65)*.010+sin(t*.14)*.3)),8.);float moon=ray*exp(-pow((vUv.x-.63)*2.5,2.))*smoothstep(.05,.4,vUv.y)*(1.-smoothstep(.7,1.,vUv.y))*.045*uMoon;outc=over(outc,vec4(vec3(.65,.78,1.)*moon,moon));",
    "float smoke=0.;for(int i=0;i<6;i++){float k=fract(t*.19+float(i)/6.);vec2 center=vec2(1192.,1008.)+vec2(14.,-12.)*k+uDir*k*(35.+85.*uWind);float r=16.+k*55.;vec2 q=(p-center)/r;smoke+=exp(-dot(q,q)*2.8)*smoothstep(0.,.12,k)*(1.-k)*(.5+.5*noise(p*.06+t*.3))*.055;}",
    "smoke=min(.17,smoke*uSmoke);outc=over(outc,vec4(vec3(.66,.68,.70)*smoke,smoke));",
    "vec2 q=vec2(p.x-p.y*(.11+.17*uWind),p.y-t*(660.+150.*uRain));vec2 cell=floor(q/vec2(34.,62.));vec2 f=fract(q/vec2(34.,62.));float h=hash(cell);float a=(1.-smoothstep(.012,.049,abs(f.x-h)))*smoothstep(.12,.22,f.y)*(1.-smoothstep(.55,.88,f.y))*step(1.-uRain*.64,hash(cell+13.))*.28*uRain;outc=over(outc,vec4(vec3(.70,.80,.91)*a,a));",
    "float flash=clamp(uFlash,0.,.45);outc=over(outc,vec4(vec3(.88,.93,1.)*flash,flash));gl_FragColor=outc;}"
  ].join("\n");
  class Runtime{
    constructor(scene){
      this.scene=scene;this.id=scene.id;this.slots=new Set();this.audio=new Set();this.timers=new Set();this.time=0;this.flash=0;this.disposed=false;this.fireKey=null;this.foxKey=null;this.foxPhase=null;
      this.root=new PIXI.Container();this.root.eventMode="none";this.root.interactiveChildren=false;
      this.root.elevation=.1;this.root.sortLayer=foundry.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS?.DRAWINGS??600;this.root.sort=20;
      this.root.position.set(canvas.dimensions.sceneX??0,canvas.dimensions.sceneY??0);
      this.fireGroup=new PIXI.Container();this.foxGroup=new PIXI.Container();this.root.addChild(this.fireGroup,this.foxGroup);
      const geom=new PIXI.Geometry().addAttribute("aVertexPosition",new Float32Array([0,0,W,0,W,H,0,H]),2).addAttribute("aUvs",new Float32Array([0,0,1,0,1,1,0,1]),2).addIndex([0,1,2,0,2,3]);
      this.uniforms={uTime:0,uRain:0,uCloud:0,uMoon:0,uSmoke:0,uFlash:0,uWind:0,uDir:[1,0]};
      this.mesh=new PIXI.Mesh(geom,new PIXI.Shader(PIXI.Program.from(vertex,weather),this.uniforms));this.root.addChild(this.mesh);
      canvas.primary.addChild(this.root);canvas.primary.sortDirty=true;
      this.ticker=canvas.app.ticker;this.tick=()=>{if(this.disposed)return;const dt=Math.min(.1,(this.ticker.deltaMS||16.7)/1000);this.time+=dt;this.flash=Math.max(0,this.flash-dt*.72);this.uniforms.uTime=this.time;this.uniforms.uFlash=this.flash;this.mesh.visible=!!(this.uniforms.uRain||this.uniforms.uCloud||this.uniforms.uMoon||this.uniforms.uSmoke||this.flash);};
      this.ticker.add(this.tick);
      this.update(scene);
    }
    removeSlot(slot){if(!slot)return;this.slots.delete(slot);slot.destroy();}
    setFire(key){
      if(key===this.fireKey)return;this.fireKey=key;this.removeSlot(this.fireSlot);this.fireSlot=null;if(!key)return;
      const rect=key==="night"?[472,288,1440,1440,180]:[936,752,512,512,60];
      const slot=new VideoSlot(this.fireGroup,"fire_"+key+".mp4",rect,true,null,null,()=>{if(this.fireSlot===slot){this.removeSlot(slot);this.fireSlot=null;}});
      this.slots.add(slot);this.fireSlot=slot;
    }
    playFox(phase){
      if(this.disposed)return;
      this.foxPhase=phase;
      const old=this.foxSlot,key=this.foxKey;
      const slot=new VideoSlot(this.foxGroup,"fox_"+phase+"_"+key+".mp4",[0,448,768,640,72],false,()=>{
        if(this.disposed||this.foxSlot!==slot)return;
        if(phase==="exit"){this.removeSlot(slot);this.foxSlot=null;this.foxPhase=null;if(this.state.fox)this.playFox("enter");}
        else this.playFox(this.state.fox?"idle":"exit");
      },()=>{if(old)this.removeSlot(old);},()=>{
        if(this.foxSlot===slot){this.removeSlot(slot);this.foxSlot=old&&!old.disposed?old:null;this.foxPhase=null;}
      });
      this.slots.add(slot);this.foxSlot=slot;
    }
    update(scene){
      this.scene=scene;const s=this.state=stateFor(scene);
      this.setFire(s.fireVideo?s.mood:null);
      if(this.foxKey!==s.mood){for(const slot of [...this.slots])if(slot.parent===this.foxGroup)this.removeSlot(slot);this.foxSlot=null;this.foxPhase=null;this.foxKey=s.mood;}
      if(!this.foxSlot&&s.fox)this.playFox(now()-s.foxSince>5200?"idle":"enter");
      const u=this.uniforms;u.uRain=s.fx.rain?s.rain:0;u.uCloud=s.fx.clouds?1:0;u.uMoon=s.fx.moonlight&&s.mood==="night"?1:0;u.uSmoke=s.fx.smoke&&s.camp==="lit"?1:0;u.uWind=s.wind;u.uDir=[Math.cos(s.direction*Math.PI/180),Math.sin(s.direction*Math.PI/180)];
      this.handleEvent(scene.getFlag(MOD,"event"));
    }
    handleEvent(e){
      if(!e?.id||lastEvents.get(this.id)===e.id)return;
      lastEvents.set(this.id,e.id);
      if(Math.abs(now()-Number(e.at))>8000)return;
      if(e.kind==="stop"){this.stopAudio();return;}
      if(e.kind==="lightning")this.flash=.42;
      const def=sounds(this.scene).find(d=>d.id===e.key&&d.group!=="loop");
      if(!def)return;
      const delay=Math.max(0,clamp(e.delay??0,0,6000)-(now()-e.at));
      const timer=setTimeout(()=>{this.timers.delete(timer);if(!this.disposed)this.playSound(def);},delay);this.timers.add(timer);
    }
    playSound(def){
      const a=new Audio(route(def.path));a.preload="auto";
      let global=1;try{global=clamp(game.settings.get("core","globalAmbientVolume"));}catch{}
      a.volume=clamp((this.state.audio[def.id]?.volume??def.volume)*global);
      const clear=()=>{this.audio.delete(a);a.onended=a.onerror=null;a.pause();a.removeAttribute("src");};
      a.onended=clear;a.onerror=clear;this.audio.add(a);a.play().catch(error=>{console.warn(MOD,"Audio blocked or missing",def.path,error);clear();});
    }
    stopAudio(){for(const t of this.timers)clearTimeout(t);this.timers.clear();for(const a of this.audio){a.onended=a.onerror=null;a.pause();a.removeAttribute("src");}this.audio.clear();}
    destroy(){if(this.disposed)return;this.disposed=true;this.stopAudio();this.ticker.remove(this.tick);for(const slot of [...this.slots])this.removeSlot(slot);try{this.root.parent?.removeChild(this.root);this.root.destroy({children:true});}catch(e){console.warn(MOD,e);}}
  }
  function teardown(){runtime?.destroy();runtime=null;}
  function sync(){
    const scene=currentScene();
    if(!managed(scene)||scene.width!==W||scene.height!==H||!canvas.primary){teardown();return;}
    try{if(runtime?.id!==scene.id){teardown();runtime=new Runtime(scene);}else runtime.update(scene);}catch(error){teardown();console.error(MOD,error);}
  }
  async function addCustom(path,group){
    const scene=requireScene();if(!safePath(path))throw Error("Выберите локальный аудиофайл");
    const custom=sounds(scene).filter(d=>d.id.startsWith("custom_"));if(custom.length>=40)throw Error("Максимум 40 дополнительных звуков");
    const id="custom_"+foundry.utils.randomID();const label=decodeURIComponent(path.split("/").pop()).replace(/\.[^.]+$/,"");
    custom.push({id,label,path,group,volume:.4});
    await commit(stateFor(scene),{scene,customSounds:custom});
  }
  async function removeCustom(id){
    const scene=requireScene(),custom=sounds(scene).filter(d=>d.id.startsWith("custom_")&&d.id!==id);
    await commit(stateFor(scene),{scene,customSounds:custom});
  }
  const refresh=()=>{if(panel?.rendered)panel.render({force:true}).catch(e=>console.warn(MOD,e));};
  async function run(fn){
    if(busy)return;busy=true;
    try{await fn();}catch(e){notify(e);}finally{busy=false;refresh();}
  }
  function pickSound(group){
    requireScene();
    const picker=new (fp())({type:"audio",callback:path=>run(()=>addCustom(path,group))});picker.render({force:true});
  }
  async function action(a,key){
    if(a==="check")return checkAssets();
    if(a==="create")return createOrOpen();
    const scene=requireScene(),s=stateFor(scene);
    if(a==="activate"){await scene.activate();return;}
    if(a==="preset")return preset(key);
    if(a==="mood"){s.mood=key;return commit(s);}
    if(a==="camp"){s.camp=key;if(key!=="lit")s.fireVideo=false;return commit(s);}
    if(a==="fire-video"){s.fireVideo=!s.fireVideo;if(s.fireVideo)s.camp="lit";return commit(s);}
    if(a==="fox"){s.fox=!s.fox;return commit(s);}
    if(a==="fx"){s.fx[key]=!s.fx[key];return commit(s);}
    if(a==="loop"){s.audio[key].on=!s.audio[key].on;return commit(s);}
    if(a==="play")return trigger(key);
    if(a==="flash")return trigger(null,"lightning");
    if(a==="thunder")return trigger("thunder_roll","lightning",1200);
    if(a==="auto"){s[key]=!s[key];return commit(s);}
    if(a==="remove")return removeCustom(key);
    if(a==="silence"){for(const d of sounds(scene))s.audio[d.id].on=false;s.autoNature=false;s.autoThunder=false;return commit(s,{event:eventData("stop")});}
    if(a==="repair")return commit(s);
  }
  function btn(label,a,key="",active=false,extra=""){
    return '<button type="button" class="sc-btn '+(active?"is-active ":"")+extra+'" data-sc-action="'+esc(a)+'" data-key="'+esc(key)+'" aria-pressed="'+(active?"true":"false")+'">'+esc(label)+'</button>';
  }
  function slider(label,kind,key,value,min=0,max=100){
    return '<label class="sc-slider"><span>'+esc(label)+'</span><input type="range" min="'+min+'" max="'+max+'" step="1" value="'+value+'" data-sc-range="'+esc(kind)+'" data-key="'+esc(key)+'"><output>'+value+(max===360?"°":"%")+'</output></label>';
  }
  function section(title,html){return '<section class="sc-section"><h3>'+esc(title)+'</h3>'+html+'</section>';}
  function soundRow(d,s){
    const loop=d.group==="loop",a=s.audio[d.id]??{on:false,volume:d.volume};
    return '<div class="sc-sound">'+btn((loop?(a.on?"● ":"○ "):"▶ ")+d.label,loop?"loop":"play",d.id,loop&&a.on)+slider("","volume",d.id,Math.round(a.volume*100))+(d.id.startsWith("custom_")?btn("×","remove",d.id,false,"sc-remove"):"")+'</div>';
  }
  class Panel extends foundry.applications.api.ApplicationV2{
    static DEFAULT_OPTIONS={id:"satoshi-clearing-panel",classes:["satoshi-clearing"],window:{title:"Satoshi · Поляна трёх троп",icon:"fa-solid fa-tree",resizable:true},position:{width:520,height:790},tag:"div"};
    async _renderHTML(){
      const el=document.createElement("div");el.className="sc-body";
      const scene=currentScene(),isManaged=managed(scene),s=stateFor(scene);
      let html='<div class="sc-head"><div class="sc-kicker">SATOSHI WORKSHOP / 0.1.1 ALPHA</div><h2>Поляна трёх троп</h2><p>2544 × 1904 · Пульт мастера</p></div>';
      html+=section("Комплект и сцена",'<div class="sc-row">'+btn("Загрузить комплект","upload")+btn("Проверить файлы","check")+btn("Создать / открыть","create")+'</div><input type="file" multiple accept=".png,.mp4,.ogg,.mp3" data-sc-files hidden><p class="sc-status" data-upload-status>'+esc(assetInfo?"Файлы: "+assetInfo.count+"/"+assetInfo.total+(assetInfo.missing.length?" · не хватает "+assetInfo.missing.length:" · комплект полный"):"Проверка комплекта не запускалась")+'</p>'+(assetInfo?.missing.length?'<details><summary>Отсутствующие файлы</summary><p>'+esc(assetInfo.missing.join(", "))+'</p></details>':"")+(isManaged?'<div class="sc-row">'+btn("Активировать для игроков","activate")+btn("Восстановить эффекты / звук","repair")+'</div>':'<p class="sc-status">Откройте или создайте управляемую сцену. Другие сцены не изменяются.</p>'));
      if(isManaged){
        html+=section("Состояния",'<div class="sc-grid">'+Object.entries(presets).map(([k,p])=>btn(p.label,"preset",k)).join("")+'</div><div class="sc-row">'+btn("☀ День","mood","day",s.mood==="day")+btn("☾ Ночь","mood","night",s.mood==="night")+'</div><div class="sc-grid">'+[["empty","Пустая"],["unlit","Лагерь без огня"],["lit","Горящий костёр"]].map(([k,l])=>btn(l,"camp",k,s.camp===k)).join("")+'</div>');
        html+=section("Видео",'<div class="sc-row">'+btn(s.fireVideo?"● Огонь: анимация":"○ Огонь: анимация","fire-video","",s.fireVideo)+btn(s.fox?"Лиса: уходит":"Лиса: появляется","fox","",s.fox)+'</div><p class="sc-status">Лиса: вход → idle → выход. Выход после конца текущего цикла.</p>');
        html+=section("Эффекты",'<div class="sc-grid">'+effects.map(([id,label])=>btn((s.fx[id]?"● ":"○ ")+label,"fx",id,s.fx[id])).join("")+'</div>'+slider("Ветер","state","wind",Math.round(s.wind*100))+slider("Направление","state","direction",Math.round(s.direction),0,360)+slider("Туман","state","fog",Math.round(s.fog*100))+slider("Дождь","state","rain",Math.round(s.rain*100))+'<div class="sc-row">'+btn("Молния","flash")+btn("Молния + гром","thunder")+btn("Автогроза","auto","autoThunder",s.autoThunder)+'</div>');
        const defs=sounds(scene);
        html+=section("Звуковой микшер",'<div class="sc-row">'+btn("Тишина","silence","",false,"sc-danger")+btn("Случайные звуки","auto","autoNature",s.autoNature)+btn("+ Фоновый","add-loop")+btn("+ Событие","add-event")+'</div>'+defs.filter(d=>d.group==="loop").map(d=>soundRow(d,s)).join(""));
        for(const [group,title] of [["nature","Лесные события"],["weather","Погода"],["story","Сюжетные звуки"],["custom","Дополнительные звуки"]]){
          const rows=defs.filter(d=>d.group===group);if(rows.length)html+=section(title,rows.map(d=>soundRow(d,s)).join(""));
        }
        html+='<p class="sc-status">Фон — штатные Ambient Sounds Foundry. Одноразовые звуки синхронизируются по сцене.</p>';
      }
      el.innerHTML=html;return el;
    }
    _replaceHTML(result,content){content.replaceChildren(result);}
    _onRender(context,options){
      super._onRender(context,options);
      const root=this.element.querySelector(".sc-body");if(!root)return;
      root.addEventListener("click",event=>{
        const b=event.target.closest("[data-sc-action]");if(!b||busy)return;
        const a=b.dataset.scAction,k=b.dataset.key;
        if(a==="upload"){root.querySelector("[data-sc-files]").click();return;}
        if(a==="add-loop"||a==="add-event"){try{pickSound(a==="add-loop"?"loop":"custom");}catch(e){notify(e);}return;}
        run(()=>action(a,k));
      });
      root.addEventListener("input",event=>{const el=event.target;if(el.matches("[data-sc-range]"))el.parentElement.querySelector("output").textContent=el.value+(el.max==="360"?"°":"%");});
      root.addEventListener("change",event=>{
        const el=event.target;
        if(el.matches("[data-sc-files]")){const fs=[...el.files];if(fs.length)run(()=>uploadPack(fs));return;}
        if(!el.matches("[data-sc-range]"))return;
        run(async()=>{const scene=requireScene(),s=stateFor(scene),k=el.dataset.key;const v=Number(el.value);
          if(el.dataset.scRange==="volume"&&s.audio[k])s.audio[k].volume=clamp(v/100);
          else if(el.dataset.scRange==="state"&&["wind","direction","fog","rain"].includes(k))s[k]=k==="direction"?v:clamp(v/100);
          await commit(s);
        });
      });
    }
  }
  function open(){requireGM();panel??=new Panel();panel.render({force:true});if(!assetInfo&&!busy)run(checkAssets);return panel;}
  function automatic(){
    if(!game.user?.isGM||game.users.activeGM?.id!==game.user.id||busy)return;
    const scene=currentScene();if(!managed(scene)||!scene.active)return;
    const s=stateFor(scene),t=now();
    if(!s.autoThunder)nextThunder=0;
    else if(!nextThunder)nextThunder=t+25000+Math.random()*45000;
    else if(t>=nextThunder){nextThunder=t+25000+Math.random()*45000;const list=["thunder_far","thunder_roll","thunder_close"];trigger(list[Math.floor(Math.random()*list.length)],"lightning",600+Math.random()*2200).catch(e=>console.warn(MOD,e));return;}
    if(!s.autoNature||s.fx.rain)nextNature=0;
    else if(!nextNature)nextNature=t+45000+Math.random()*105000;
    else if(t>=nextNature){nextNature=t+45000+Math.random()*105000;const list=s.mood==="night"?["wolf","owl","twig","rustle"]:["raven","wings","twig","rustle"];trigger(list[Math.floor(Math.random()*list.length)]).catch(e=>console.warn(MOD,e));}
  }
  Hooks.once("init",()=>{
    game.modules.get(MOD).api={version:"0.1.1",open,createOrOpen,checkAssets,preset,trigger,status:()=>({scene:currentScene()?.name,managed:managed(currentScene()),state:managed(currentScene())?stateFor(currentScene()):null,runtime:!!runtime,assets:assetInfo&&{count:assetInfo.count,total:assetInfo.total,missing:assetInfo.missing}})};
  });
  Hooks.on("getSceneControlButtons",controls=>{
    if(!game.user?.isGM||!controls.tokens?.tools)return;
    controls.tokens.tools.satoshiClearing={name:"satoshiClearing",title:"Satoshi · Поляна трёх троп",icon:"fa-solid fa-tree",order:Object.keys(controls.tokens.tools).length,button:true,visible:true,onChange:()=>open()};
  });
  Hooks.on("canvasReady",()=>{nextNature=nextThunder=0;sync();refresh();});
  Hooks.on("canvasTearDown",()=>{teardown();nextNature=nextThunder=0;});
  Hooks.on("updateScene",(scene,changes)=>{if(scene.id===currentScene()?.id){if(changes.flags?.[MOD]!==undefined||changes.background!==undefined){sync();if(!busy)refresh();}}});
  Hooks.once("ready",()=>{if(currentScene())sync();if(game.user.isGM)setInterval(automatic,4000);});
})();
