// Satoshi Clearing 0.3.1 + sunlight-1; Foundry VTT 13; shared Satoshi FX director.
(function clearingModule(){
  "use strict";
  const MOD="satoshi-clearing", FX="satoshi-fx", DIR="modules/satoshi-clearing/assets/media", W=2544,H=1904;
  function director(){const d=game.modules.get(FX)?.api?.director;if(!d)throw Error("Требуется Map Effects & Director 0.2.1");return d;}
  const refresh=()=>game.modules.get(FX)?.api?.director?.refresh();
  const effects=[
    ["canopies","Кроны / ветер"],["ground-mist","Туман"],["day-dust","Пыль в воздухе"],["fire-glow","Свечение огня"],["campfire-sparks","Искры"],["night-fireflies","Светлячки"],["woodland-moth","Мотылёк"],
    ["clouds","Тени облаков"],["sunlight","Солнечные лучи · мягкие"],["sunlight-strong","Солнечные лучи · яркие"],["moonlight","Лунные лучи"],["smoke","Дым костра"],["rain","Дождь"]
  ];
  const builtin=[
    ["campfire","Костёр","loop",.55],["crickets","Сверчки","loop",.30],["forest","Лесной фон","loop",.28],["morning","Утренние птицы","loop",.32],["rain","Дождь","loop",.45],
    ["wolf","Волк","nature",.60],["owl","Сова","nature",.45],["fox","Крик лисы","nature",.38],["raven","Ворон","nature",.48],["wings","Взмах крыльев","nature",.42],["rustle","Шорох листвы","nature",.45],["twig","Хруст ветки","nature",.55],
    ["sobbing","Женский плач","story",.45],["undead","Орда нежити","story",.55],["bones","Треск костей","story",.52],["whisper","Шёпот","story",.45],["ghost","Голос призрака","story",.48],["ghost_female","Призрачный шёпот","story",.45]
  ].map(([id,label,group,volume])=>({id,label,group,volume,path:DIR+"/"+id+(group==="loop"?".ogg":".mp3")}));
  const defaultFx={"canopies":true,"ground-mist":false,"day-dust":true,"fire-glow":true,"campfire-sparks":true,"night-fireflies":true,"woodland-moth":false,clouds:true,sunlight:true,"sunlight-strong":false,moonlight:false,smoke:true,rain:false};
  const clamp=(n,lo=0,hi=1)=>Number.isFinite(Number(n))?Math.max(lo,Math.min(hi,Number(n))):lo;
  const now=()=>Number(game.time?.serverTime)||Date.now();
  const route=path=>foundry.utils.getRoute(path);
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const managed=s=>!!s?.getFlag(MOD,"managed");
  const initialized=s=>managed(s)&&s.getFlag(MOD,"initialized")!==false&&String(s.background?.src).startsWith(DIR+"/");
  const currentScene=()=>globalThis.canvas?.ready?canvas.scene:null;
  const safePath=p=>typeof p==="string"&&p.length<512&&!p.includes("..")&&!/^(?:[a-z]+:|\/\/)/i.test(p)&&/\.(ogg|mp3|wav|flac|m4a|opus|webm)$/i.test(p);
  let busy=false,runtime=null,selectedSceneId=null,fxPreset=null,nextNature=0,nextThunder=0,timer=null;
  const lastEvents=new Map();
  function sounds(scene,customOverride){
    const custom=customOverride??scene?.getFlag(MOD,"customSounds")??[];
    return [...builtin,...(Array.isArray(custom)?custom:[]).filter(s=>s&&/^custom_[A-Za-z0-9]+$/.test(s.id)&&safePath(s.path)&&["loop","custom"].includes(s.group)).slice(0,40).map(s=>({id:s.id,label:String(s.label).slice(0,120),path:s.path,group:s.group,volume:clamp(s.volume??.4)}))];
  }
  function stateFor(scene,raw,customOverride){
    const v=raw??scene?.getFlag(MOD,"state")??{};
    const mood=v.mood==="night"?"night":"day",camp=["empty","unlit","lit"].includes(v.camp)?v.camp:"lit";
    const fx=Object.fromEntries(effects.map(([id])=>[id,typeof v.fx?.[id]==="boolean"?v.fx[id]:defaultFx[id]]));
    if(v.fx?.sunlight===undefined&&v.fx?.["sunlight-strong"]===undefined){
      fx.sunlight=mood==="day"&&!v.rain;fx["sunlight-strong"]=false;
      if(fx.sunlight)fx.clouds=true;
    }
    if(fx["sunlight-strong"])fx.sunlight=false;
    const audio=Object.fromEntries(sounds(scene,customOverride).map(d=>[d.id,{on:d.group==="loop"&&Boolean(v.audio?.[d.id]?.on??(d.id===(mood==="night"?"crickets":"forest")||(d.id==="campfire"&&camp==="lit"))),volume:clamp(v.audio?.[d.id]?.volume??d.volume)}]));
    const nightLight=v.nightLight==="dark"?"dark":"moon";
    return {mood,camp,nightLight,fx,audio,wind:clamp(v.wind??.25),direction:clamp(v.direction??35,0,360),fog:clamp(v.fog??.25),rain:clamp(v.rain??0),fireVideo:camp==="lit"&&Boolean(v.fireVideo??true),fox:!!v.fox,foxSince:Number(v.foxSince)||0,autoNature:!!v.autoNature,autoThunder:!!v.autoThunder};
  }
  const presets={
    day:{label:"День",mood:"day",wind:.25,fog:.25,rain:0,fx:{...defaultFx},loops:["forest"],autoNature:false,autoThunder:false},
    night:{label:"Ночь",mood:"night",wind:.15,fog:.24,rain:0,fx:{...defaultFx,"day-dust":false,"ground-mist":true,clouds:false,sunlight:false,moonlight:true},loops:["crickets"],autoNature:false,autoThunder:false},
    rain:{label:"Дождь",wind:.4,fog:.35,rain:.45,fx:{...defaultFx,"day-dust":false,"night-fireflies":false,"ground-mist":true,rain:true,clouds:true,sunlight:false,smoke:false},loops:["rain"],autoNature:false,autoThunder:false},
    storm:{label:"Гроза (без грома)",wind:.85,fog:.35,rain:.9,fx:{...defaultFx,"day-dust":false,"night-fireflies":false,"ground-mist":true,rain:true,clouds:true,sunlight:false,smoke:false},loops:["rain"],autoNature:false,autoThunder:true},
    dread:{label:"Тревога",mood:"night",wind:.08,fog:.68,rain:0,fx:{...defaultFx,"day-dust":false,"night-fireflies":false,"woodland-moth":false,"ground-mist":true,clouds:false,sunlight:false,moonlight:true},loops:[],autoNature:false,autoThunder:false}
  };
  function notify(e){console.error(MOD,e);ui.notifications.error("Поляна: "+(e?.message??e));}
  function requireGM(){if(!game.user?.isGM)throw Error("Только мастер");}
  function availableScenes(){return game.scenes.filter(managed).sort((a,b)=>a.name.localeCompare(b.name,"ru"));}
  function selectedScene(){const scenes=availableScenes();return scenes.find(s=>s.id===selectedSceneId)??scenes.find(s=>s.id===currentScene()?.id)??scenes.find(initialized)??scenes[0]??null;}
  function requireScene(s=currentScene()) {requireGM();if(!initialized(s))throw Error("Импортируйте готовое приключение 0.3.1 из компендиума; старые заглушки не используются.");if(s.width!==W||s.height!==H)throw Error("Размер сцены должен быть 2544 × 1904");return s;}
  async function getFx(){
    const api=game.modules.get(FX)?.api;
    if(!game.modules.get(FX)?.active||!api)throw Error("Включите модуль Satoshi FX");
    if(!fxPreset){const r=await fetch(route("modules/"+MOD+"/presets/clearing.json")+"?rev=sunlight-1");if(!r.ok)throw Error("Не найден пресет поляны");fxPreset=await r.json();}
    return {api,preset:fxPreset};
  }
  async function fxConfig(state){
    const {api,preset}=await getFx();
    const p={...preset,effects:preset.effects.filter(e=>state.fx[e.id])};
    const errors=api.validate(p);if(errors.length)throw Error(errors.join("; "));
    return {preset:p,state:{mood:state.mood,wind:state.wind,direction:state.direction,fog:state.fog,fire:state.camp==="lit",wildlife:true}};
  }
  async function syncAmbient(scene,state,customOverride){
    const defs=sounds(scene,customOverride).filter(d=>d.group==="loop"),existing=[...scene.sounds].filter(d=>d.getFlag(MOD,"managed"));
    const byId=new Map(existing.map(d=>[d.getFlag(MOD,"key"),d])),dim=scene.dimensions,ox=dim.sceneX??0,oy=dim.sceneY??0;
    const distance=Number(scene.grid.distance)||5,size=Number(scene.grid.size)||100;
    const create=[],update=[],remove=existing.filter(d=>!defs.some(s=>s.id===d.getFlag(MOD,"key"))).map(d=>d.id);
    for(const d of defs){
      const on=state.audio[d.id]?.on??false,old=byId.get(d.id);if(!old&&!on)continue;
      const isFire=d.id==="campfire";
      const data={path:d.path,x:ox+(isFire?1192:W/2),y:oy+(isFire?1008:H/2),radius:(isFire?780:Math.hypot(W,H))*distance/size,repeat:true,volume:state.audio[d.id]?.volume??d.volume,walls:false,easing:isFire,hidden:!on,flags:{[MOD]:{managed:true,key:d.id}}};
      if(old){if(old.hidden!==data.hidden||old.volume!==data.volume||old.path!==data.path||old.x!==data.x||old.y!==data.y||Math.abs(old.radius-data.radius)>.01)update.push({_id:old.id,...data});}else create.push(data);
    }
    if(remove.length)await scene.deleteEmbeddedDocuments("AmbientSound",remove);
    if(update.length)await scene.updateEmbeddedDocuments("AmbientSound",update);
    if(create.length)await scene.createEmbeddedDocuments("AmbientSound",create);
  }
  // Opt-in native visibility and campfire light. Never touch non-managed scenes/lights.
  function tacticalLighting(scene,state,changes){
    if(scene.getFlag(MOD,"tacticalLighting")!==true)return null;
    const lights=[...scene.lights].filter(d=>d.getFlag(MOD,"tacticalLight")==="campfire-v1");
    if(lights.length!==1)throw Error("Тактический свет: нужен один управляемый источник костра");
    const day=state.mood==="day",moon=!day&&state.nightLight==="moon",darkness=day?0:.35;
    const globalEnabled=day||moon;
    if(scene.tokenVision!==true)changes.tokenVision=true;
    if(scene.environment.globalLight.enabled!==globalEnabled)changes["environment.globalLight.enabled"]=globalEnabled;
    if(scene.environment.globalLight.bright!==day)changes["environment.globalLight.bright"]=day;
    if(Math.abs(scene.environment.darknessLevel-darkness)>.001)changes["environment.darknessLevel"]=darkness;
    return lights[0];
  }
  async function commit(raw,{scene=requireScene(),event=null,customSounds=null}={}){
    requireScene(scene);const prev=stateFor(scene),state=stateFor(scene,raw,customSounds??undefined);
    if(state.fox!==prev.fox)state.foxSince=now();
    const config=await fxConfig(state),changes={["flags."+MOD+".state"]:state,["flags."+FX+".config"]:config};
    const bg=DIR+"/"+state.mood+"_"+state.camp+".webp";
    if(scene.background.src!==bg)changes["background.src"]=bg;
    if(event)changes["flags."+MOD+".event"]=event;
    if(customSounds!==null)changes["flags."+MOD+".customSounds"]=customSounds;
    const light=tacticalLighting(scene,state,changes);
    await scene.update(changes);
    if(light&&light.hidden!==(state.camp!=="lit"))await scene.updateEmbeddedDocuments("AmbientLight",[{_id:light.id,hidden:state.camp!=="lit"}]);
    await syncAmbient(scene,state,customSounds??undefined);return state;
  }
  function eventData(kind,key=null,delay=0){return {id:foundry.utils.randomID(),kind,key,delay,at:now()};}
  async function trigger(key,kind="sound",delay=0,scene=requireScene()){
    requireScene(scene);if(key!==null&&!sounds(scene).some(d=>d.id===key&&d.group!=="loop"))throw Error("Неизвестный звук");
    await scene.setFlag(MOD,"event",eventData(kind,key,delay));
  }
  async function preset(name,scene=requireScene(),nightLight=null){
    const p=presets[name];if(!p)throw Error("Неизвестный пресет");requireScene(scene);const s=stateFor(scene);
    s.mood=p.mood??s.mood;s.wind=p.wind;s.fog=p.fog;s.rain=p.rain;s.fx={...p.fx};s.autoNature=p.autoNature;s.autoThunder=p.autoThunder;
    if(nightLight!==null){if(!["moon","dark"].includes(nightLight))throw Error("Неизвестный режим ночного света");s.nightLight=nightLight;}
    if(s.mood==="night"&&s.nightLight==="dark")s.fx.moonlight=false;
    for(const d of sounds(scene).filter(d=>d.group==="loop"))s.audio[d.id].on=p.loops.includes(d.id)||(d.id==="campfire"&&s.camp==="lit"&&name!=="dread");
    if(name==="storm"||name==="rain")s.fox=false;
    return commit(s,{scene});
  }
  function openAdventure(){requireGM();const pack=game.packs.get(MOD+".adventures");if(!pack)throw Error("Компендиум приключения не найден");return pack.render(true);}
  async function createOrOpen(){requireGM();const scene=selectedScene();if(!initialized(scene)){openAdventure();return null;}await scene.view();return scene;}
  // Video crop coordinates are exact; feather mask does not change map geometry.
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
      v.onended=()=>{if(!this.disposed)onEnd?.();};v.onerror=()=>{if(!this.disposed){console.warn(MOD,"Video load error",file,v.error);onError?.(v.error);}};
      v.src=route(DIR+"/"+file);v.load();
    }
    destroy(){if(this.disposed)return;this.disposed=true;const v=this.video;v.onloadeddata=v.onended=v.onerror=null;v.pause();try{this.node.parent?.removeChild(this.node);this.node.destroy({children:true});this.texture?.destroy(true);this.maskTexture?.destroy(true);}catch(e){console.warn(MOD,e);}v.removeAttribute("src");v.load();}
  }
  const vertex=[
    "precision highp float; attribute vec2 aVertexPosition; attribute vec2 aUvs; uniform mat3 translationMatrix; uniform mat3 projectionMatrix; varying vec2 vUv;",
    "void main(){vUv=aUvs;gl_Position=vec4((projectionMatrix*translationMatrix*vec3(aVertexPosition,1.0)).xy,0.0,1.0);}"
  ].join("\n");
  const weather=[
    "precision highp float; varying vec2 vUv; uniform float uTime; uniform float uRain; uniform float uCloud; uniform float uSun; uniform float uMoon; uniform float uSmoke; uniform float uFlash; uniform float uWind; uniform vec2 uDir;",
    "float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*4375.1);}",
    "float noise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);}",
    "vec4 over(vec4 a,vec4 b){return b+a*(1.-b.a);}",
    // Same three openings, direction and cloud cycle as the approved full-resolution preview.
    "vec2 shaft(vec2 p,vec2 origin,float len,float w0,float w1,float weight,float j,float dapple){vec2 d=vec2(-.57,.822);vec2 q=p-origin;float u=dot(q,d)/len;float v=dot(q,vec2(-d.y,d.x));float width=mix(w0,w1,clamp(u,0.,1.));v+=3.*sin(u*8.+j*2.)+2.4*sin(u*18.-j);float profile=exp(-.5*pow(v/width,2.));float core=exp(-.5*pow(v/(width*.32),2.));float env=smoothstep(-.10,.10,u)*(1.-smoothstep(.68,1.14,u));float beam=weight*env*(.76*profile+.24*core)*(.80+.20*cos(v*.22+sin(u*7.+j)*1.5))*(.72+.28*dapple);float patch=weight*exp(-.5*pow((u-.70)/.32,2.)-.5*pow(v/(width*1.12),2.))*dapple;return vec2(beam,patch);}",
    "void main(){vec2 p=vUv*vec2(2544.,1904.);float t=uTime;vec4 outc=vec4(0.);",
    "if(uSun>.5){vec2 q=p*.5;float phase=t*.5235988;float density=.50+.32*sin(dot(q,vec2(.0065,.0027))-phase)+.16*sin(dot(q,vec2(.003,-.0055))+phase+.7)+.09*sin(dot(q,vec2(.0092,.0048))-2.*phase+1.4)+.18*(noise(vUv*vec2(8.,6.))-.5);float cover=smoothstep(.23,.72,density)*uCloud;float sun=1.-cover;float strong=step(1.5,uSun);float dapple=.4+.6*smoothstep(.28,.72,.52*noise(q/33.)+.30*noise(q/16.)+.18*noise(q/8.));vec2 rays=shaft(q,vec2(824.,138.),430.,23.,47.,1.,0.,dapple)+shaft(q,vec2(1006.,213.),400.,19.,44.,.84,1.,dapple)+shaft(q,vec2(1192.,338.),465.,22.,51.,.88,2.,dapple);float shade=cover*mix(.055,.105,strong);outc=over(outc,vec4(vec3(.025,.035,.045)*shade,shade));vec2 o=(q-vec2(650.,510.))/vec2(590.,440.);float ground=exp(-pow(o.x,4.)-pow(o.y,4.));float patch=min(.26,mix(.036,.064,strong)*ground*(.15+.85*sun)+mix(.09,.20,strong)*rays.y*(.09+.91*sun));outc=over(outc,vec4(vec3(1.,.86,.61)*patch,patch));float haze=min(.22,mix(.042,.145,strong)*rays.x*(.05+.95*sun));outc=over(outc,vec4(vec3(1.,.83,.63)*haze,haze));}else{float c=smoothstep(.35,.8,noise(vUv*4.-uDir*t*.022))*.18*uCloud;outc=over(outc,vec4(vec3(.015,.025,.04)*c,c));}",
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
      this.root.name="satoshi-clearing-ground";this.root.elevation=0;this.root.sortLayer=foundry.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS?.TILES??500;this.root.sort=20;this.root.zIndex=0;
      this.root.position.set(canvas.dimensions.sceneX??0,canvas.dimensions.sceneY??0);
      this.fireGroup=new PIXI.Container();this.foxGroup=new PIXI.Container();this.root.addChild(this.fireGroup,this.foxGroup);
      const geom=new PIXI.Geometry().addAttribute("aVertexPosition",new Float32Array([0,0,W,0,W,H,0,H]),2).addAttribute("aUvs",new Float32Array([0,0,1,0,1,1,0,1]),2).addIndex([0,1,2,0,2,3]);
      this.uniforms={uTime:0,uRain:0,uCloud:0,uSun:0,uMoon:0,uSmoke:0,uFlash:0,uWind:0,uDir:[1,0]};
      this.mesh=new PIXI.Mesh(geom,new PIXI.Shader(PIXI.Program.from(vertex,weather),this.uniforms));this.root.addChild(this.mesh);
      canvas.primary.addChild(this.root);canvas.primary.sortDirty=true;
      this.ticker=canvas.app.ticker;this.tick=()=>{if(this.disposed)return;const dt=Math.min(.1,(this.ticker.deltaMS||16.7)/1000);this.time+=dt;this.flash=Math.max(0,this.flash-dt*.72);this.uniforms.uTime=this.time;this.uniforms.uFlash=this.flash;this.mesh.visible=!!(this.uniforms.uRain||this.uniforms.uCloud||this.uniforms.uSun||this.uniforms.uMoon||this.uniforms.uSmoke||this.flash);};
      this.ticker.add(this.tick);this.update(scene);
    }
    removeSlot(slot){if(!slot)return;this.slots.delete(slot);slot.destroy();}
    setFire(key){
      if(key===this.fireKey)return;this.fireKey=key;this.removeSlot(this.fireSlot);this.fireSlot=null;if(!key)return;
      const rect=key==="night"?[472,288,1440,1440,180]:[936,752,512,512,60];
      const slot=new VideoSlot(this.fireGroup,"fire_"+key+".webm",rect,true,null,null,()=>{if(this.fireSlot===slot){this.removeSlot(slot);this.fireSlot=null;this.fireKey=null;}});
      this.slots.add(slot);this.fireSlot=slot;
    }
    playFox(phase){
      if(this.disposed)return;this.foxPhase=phase;const old=this.foxSlot,key=this.foxKey;
      const slot=new VideoSlot(this.foxGroup,"fox_"+phase+"_"+key+".webm",[0,448,768,640,72],false,()=>{
        if(this.disposed||this.foxSlot!==slot)return;
        if(phase==="exit"){this.removeSlot(slot);this.foxSlot=null;this.foxPhase=null;if(this.state.fox)this.playFox("enter");}
        else this.playFox(this.state.fox?"idle":"exit");
      },()=>{if(old)this.removeSlot(old);},()=>{if(this.foxSlot===slot){this.removeSlot(slot);this.foxSlot=old&&!old.disposed?old:null;this.foxPhase=null;}});
      this.slots.add(slot);this.foxSlot=slot;
    }
    update(scene){
      this.scene=scene;const s=this.state=stateFor(scene);this.setFire(s.fireVideo?s.mood:null);
      if(this.foxKey!==s.mood){for(const slot of [...this.slots])if(slot.parent===this.foxGroup)this.removeSlot(slot);this.foxSlot=null;this.foxPhase=null;this.foxKey=s.mood;}
      if(!this.foxSlot&&s.fox)this.playFox(now()-s.foxSince>5200?"idle":"enter");
      const u=this.uniforms;u.uRain=s.fx.rain?s.rain:0;u.uCloud=s.fx.clouds?1:0;u.uSun=s.mood==="day"&&!s.rain?(s.fx["sunlight-strong"]?2:s.fx.sunlight?1:0):0;u.uMoon=s.fx.moonlight&&s.mood==="night"?1:0;u.uSmoke=s.fx.smoke&&s.camp==="lit"?1:0;u.uWind=s.wind;u.uDir=[Math.cos(s.direction*Math.PI/180),Math.sin(s.direction*Math.PI/180)];
      this.handleEvent(scene.getFlag(MOD,"event"));
    }
    handleEvent(e){
      if(!e?.id||lastEvents.get(this.id)===e.id)return;lastEvents.set(this.id,e.id);
      if(Math.abs(now()-Number(e.at))>8000)return;if(e.kind==="stop"){this.stopAudio();return;}if(e.kind==="lightning")this.flash=.42;
      const def=sounds(this.scene).find(d=>d.id===e.key&&d.group!=="loop");if(!def)return;
      const delay=Math.max(0,clamp(e.delay??0,0,6000)-(now()-e.at));
      const t=setTimeout(()=>{this.timers.delete(t);if(!this.disposed)this.playSound(def);},delay);this.timers.add(t);
    }
    playSound(def){
      const a=new Audio(route(def.path));a.preload="auto";let global=1;try{global=clamp(game.settings.get("core","globalAmbientVolume"));}catch{}
      a.volume=clamp((this.state.audio[def.id]?.volume??def.volume)*global);
      const clear=()=>{this.audio.delete(a);a.onended=a.onerror=null;a.pause();a.removeAttribute("src");};
      a.onended=clear;a.onerror=clear;this.audio.add(a);a.play().catch(error=>{console.warn(MOD,"Audio blocked or missing",def.path,error);clear();});
    }
    stopAudio(){for(const t of this.timers)clearTimeout(t);this.timers.clear();for(const a of this.audio){a.onended=a.onerror=null;a.pause();a.removeAttribute("src");}this.audio.clear();}
    destroy(){if(this.disposed)return;this.disposed=true;this.stopAudio();this.ticker.remove(this.tick);for(const slot of [...this.slots])this.removeSlot(slot);try{this.root.parent?.removeChild(this.root);this.root.destroy({children:true});}catch(e){console.warn(MOD,e);}}
  }
  function teardown(){runtime?.destroy();runtime=null;}
  function sync(){const scene=currentScene();if(!initialized(scene)||scene.width!==W||scene.height!==H||!canvas.primary){teardown();return;}try{if(runtime?.id!==scene.id){teardown();runtime=new Runtime(scene);}else runtime.update(scene);}catch(error){teardown();console.error(MOD,error);}}
  async function addCustom(path,group,scene=requireScene()){
    requireScene(scene);if(!safePath(path))throw Error("Выберите локальный аудиофайл");
    const custom=sounds(scene).filter(d=>d.id.startsWith("custom_"));if(custom.length>=40)throw Error("Максимум 40 дополнительных звуков");
    const id="custom_"+foundry.utils.randomID(),label=decodeURIComponent(path.split("/").pop()).replace(/\.[^.]+$/,"");custom.push({id,label,path,group,volume:.4});await commit(stateFor(scene),{scene,customSounds:custom});
  }
  async function removeCustom(id,scene=requireScene()){requireScene(scene);await commit(stateFor(scene),{scene,customSounds:sounds(scene).filter(d=>d.id.startsWith("custom_")&&d.id!==id)});}
  async function run(fn){if(busy)return;busy=true;try{await fn();}catch(e){notify(e);}finally{busy=false;refresh();}}
  function pickSound(group,scene=selectedScene()){requireScene(scene);const Picker=foundry.applications.apps.FilePicker;new Picker({type:"audio",callback:path=>run(()=>addCustom(path,group,scene))}).render({force:true});}
  async function action(a,key,scene=selectedScene()){
    if(a==="import")return openAdventure();if(a==="view"){requireScene(scene);return scene.view();}
    requireScene(scene);const s=stateFor(scene),save=(event=null)=>commit(s,{scene,event});
    if(a==="activate")return scene.activate();if(a==="preset"||a==="mood")return preset(key,scene);
    if(a==="night-light"){
      if(!["moon","dark"].includes(key))throw Error("Неизвестный режим ночного света");
      if(scene.getFlag(MOD,"tacticalLighting")!==true)throw Error("Тактическое освещение не настроено для этой сцены");
      if(s.mood!=="night")return preset("night",scene,key);
      s.nightLight=key;s.fx.moonlight=key==="moon";return save();
    }
    if(a==="camp"){s.camp=key;s.fireVideo=key==="lit";s.audio.campfire.on=key==="lit";return save();}
    if(a==="fire-video"){s.fireVideo=!s.fireVideo;if(s.fireVideo){s.camp="lit";s.audio.campfire.on=true;}return save();}
    if(a==="fox"){s.fox=!s.fox;return save();}if(a==="fx"){s.fx[key]=!s.fx[key];if(s.fx[key]&&key==="sunlight")s.fx["sunlight-strong"]=false;if(s.fx[key]&&key==="sunlight-strong")s.fx.sunlight=false;return save();}if(a==="loop"){s.audio[key].on=!s.audio[key].on;return save();}
    if(a==="play")return trigger(key,"sound",0,scene);if(a==="flash")return trigger(null,"lightning",0,scene);
    if(a==="auto"){s[key]=!s[key];return save();}if(a==="remove")return removeCustom(key,scene);
    if(a==="silence"){for(const d of sounds(scene))s.audio[d.id].on=false;s.autoNature=false;s.autoThunder=false;return save(eventData("stop"));}
    if(a==="grid-calibrate")return calibrateAll();
    if(a==="repair")return save();
  }
  function btn(label,a,key="",active=false,extra=""){return '<button type="button" class="sc-btn '+(active?"is-active ":"")+extra+'" data-sc-action="'+esc(a)+'" data-key="'+esc(key)+'" aria-pressed="'+(active?"true":"false")+'">'+esc(label)+'</button>';}
  function slider(label,kind,key,value,min=0,max=100){return '<label class="sc-slider"><span>'+esc(label)+'</span><input type="range" min="'+min+'" max="'+max+'" step="1" value="'+value+'" data-sc-range="'+esc(kind)+'" data-key="'+esc(key)+'"><output>'+value+(max===360?"°":"%")+'</output></label>';}
  function section(title,html){return '<section class="sc-section"><h3>'+esc(title)+'</h3>'+html+'</section>';}
  function soundRow(d,s){const loop=d.group==="loop",a=s.audio[d.id]??{on:false,volume:d.volume};return '<div class="sc-sound">'+btn((loop?(a.on?"● ":"○ "):"▶ ")+d.label,loop?"loop":"play",d.id,loop&&a.on)+slider("","volume",d.id,Math.round(a.volume*100))+(d.id.startsWith("custom_")?btn("×","remove",d.id,false,"sc-remove"):"")+'</div>';}
  function renderProvider(tab){
    const el=document.createElement("div");el.className="sc-body";
    const list=availableScenes().filter(initialized),scene=selectedScene(),ready=initialized(scene),s=stateFor(scene);
    const row=h=>'<div class="sc-row">'+h+'</div>',grid=h=>'<div class="sc-grid">'+h+'</div>',cols=h=>'<div class="sc-layout">'+h+'</div>';
    let html='<div class="sc-head"><div><h2>Поляна трёх троп</h2><p class="sc-status">2544 × 1904 · '+(ready?esc(scene.name)+(scene.active?' · <span class="sc-live">У ИГРОКОВ</span>':'')+(currentScene()?.id===scene.id?' · ВЫ ЗДЕСЬ':''):'Не импортирована')+'</p></div><div class="sc-row">';
    if(list.length>1)html+='<select data-sc-scene aria-label="Выбрать сцену">'+list.map(d=>'<option value="'+esc(d.id)+'" '+(d.id===scene.id?'selected':'')+'>'+esc(d.name)+'</option>').join("")+'</select>';
    html+=ready?btn("СМОТРЕТЬ","view")+btn("ВСЕМ","activate","",scene.active,"sc-primary"):btn("ОТКРЫТЬ КОМПЕНДИУМ","import","",false,"sc-primary");html+='</div></div>';
    if(!ready){html+=section("Приключение",'<p class="sc-status">Импортируйте готовую поляну из компендиума. Медиа входят в установленный модуль; дополнительная настройка не нужна.</p>'+row(btn("Импортировать приключение","import","",false,"sc-primary")));}
    else if(tab==="setup"){
      html+=section("Комплект 0.3.1",'<p class="sc-status">Все доступные медиа установлены вместе с картой. Дополнительная загрузка не нужна.</p>'+row(btn("Открыть приключение","import")+btn("Все поляны · 200 px / 5 ft","grid-calibrate"))+ '<p class="sc-status">В этой сборке 32 медиафайла. Записи грома, ветра, шагов, порывов и скрипа дерева ещё не добавлены. Визуальные ветер, дождь и молнии доступны.</p>');
    }else if(tab==="maps"){
      html+=section("Состояния сцены",row(Object.entries(presets).map(([k,p])=>btn(p.label,"preset",k)).join(""))+'<p class="sc-status">Пресет изменяет атмосферу, сохраняя наполнение карты.</p>');
      const native=scene.getFlag(MOD,"tacticalLighting")===true;
      const times=btn("День","mood","day",s.mood==="day")+(native?btn("Лунная ночь","night-light","moon",s.mood==="night"&&s.nightLight==="moon")+btn("Безлунная ночь","night-light","dark",s.mood==="night"&&s.nightLight==="dark"):btn("Ночь","mood","night",s.mood==="night"));
      html+=cols(section("Время суток",row(times)+(native?'<p class="sc-status">Луна: штатный тусклый глобальный свет. Без луны: свет костра, факелы и тёмное зрение. Выбор запоминается.</p>':""))+section("Наполнение карты",row([["empty","Пустая поляна"],["unlit","Лагерь без огня"],["lit","Горящий костёр"]].map(([k,l])=>btn(l,"camp",k,s.camp===k)).join(""))));
    }else if(tab==="effects"){
      html+=cols(section("Визуальные эффекты",grid(effects.map(([id,label])=>btn((s.fx[id]?"● ":"○ ")+label,"fx",id,s.fx[id])).join("")))+section("Параметры погоды",slider("Ветер","state","wind",Math.round(s.wind*100))+slider("Направление","state","direction",Math.round(s.direction),0,360)+slider("Туман","state","fog",Math.round(s.fog*100))+slider("Дождь","state","rain",Math.round(s.rain*100))+row(btn("Молния","flash")+btn("Автомолнии","auto","autoThunder",s.autoThunder))));
    }else if(tab==="sounds"){
      const defs=sounds(scene);html+=section("Управление звуком",row(btn("ТИШИНА","silence","",false,"sc-danger")+btn("Случайные звуки","auto","autoNature",s.autoNature)+btn("+ Фоновый","add-loop")+btn("+ Событие","add-event")));
      html+=cols(section("Фоновый микшер",defs.filter(d=>d.group==="loop").map(d=>soundRow(d,s)).join(""))+section("Лесные события",defs.filter(d=>d.group==="nature").map(d=>soundRow(d,s)).join(""))+section("Сюжетные звуки",defs.filter(d=>d.group==="story").map(d=>soundRow(d,s)).join("")));
      const custom=defs.filter(d=>d.group==="custom");if(custom.length)html+=section("Дополнительные звуки",custom.map(d=>soundRow(d,s)).join(""));
    }else if(tab==="events"){
      html+=cols(section("Костёр и живая природа",row(btn(s.fireVideo?"● Анимация огня":"○ Анимация огня","fire-video","",s.fireVideo)+btn(s.fox?"Лиса · увести":"Лиса · показать","fox","",s.fox))+'<p class="sc-status">Лиса: вход → ожидание → уход в конце цикла.</p>')+section("Сюжетные звуки",grid(sounds(scene).filter(d=>d.group==="story").map(d=>btn("▶ "+d.label,"play",d.id)).join(""))));
    }
    el.innerHTML=html;return el;
  }
  function bindProvider(root){
    root.addEventListener("click",event=>{const b=event.target.closest("[data-sc-action]");if(!b||busy)return;const a=b.dataset.scAction,k=b.dataset.key,scene=selectedScene();if(a==="add-loop"||a==="add-event"){try{pickSound(a==="add-loop"?"loop":"custom",scene);}catch(e){notify(e);}return;}run(()=>action(a,k,scene));});
    root.addEventListener("input",event=>{const el=event.target;if(el.matches("[data-sc-range]"))el.parentElement.querySelector("output").textContent=el.value+(el.max==="360"?"°":"%");});
    root.addEventListener("change",event=>{const el=event.target;if(el.matches("[data-sc-scene]")){selectedSceneId=el.value;refresh();return;}if(!el.matches("[data-sc-range]"))return;const target=selectedScene();run(async()=>{const scene=requireScene(target),s=stateFor(scene),k=el.dataset.key,v=Number(el.value);if(el.dataset.scRange==="volume"&&s.audio[k])s.audio[k].volume=clamp(v/100);else if(el.dataset.scRange==="state"&&["wind","direction","fog","rain"].includes(k))s[k]=k==="direction"?v:clamp(v/100);await commit(s,{scene});});});
  }
  async function calibrateGrid(scene=requireScene()){
    requireScene(scene);
    const changes={"grid.type":CONST.GRID_TYPES.SQUARE,"grid.size":200,"grid.distance":5,"grid.units":"ft","grid.style":"solidLines","grid.thickness":1,"grid.alpha":.2};
    const oldBg=scene.background?.src;
    if(/^modules\/satoshi-clearing\/assets\/media\/(day|night)_(empty|unlit|lit)\.png$/.test(oldBg??""))changes["background.src"]=oldBg.replace(/\.png$/,".webp");
    await scene.update(changes);
    await syncAmbient(scene,stateFor(scene));
    return {sceneId:scene.id,grid:scene.toObject().grid};
  }
  async function calibrateAll(){
    requireGM();const result=[];
    for(const scene of availableScenes().filter(s=>initialized(s)&&s.width===W&&s.height===H))result.push(await calibrateGrid(scene));
    ui.notifications.info("Поляна: обновлено сцен "+result.length);
    return result;
  }
  function open(){requireGM();return director().open(MOD);}
  function automatic(){
    if(!game.user?.isGM||game.users.activeGM?.id!==game.user.id||busy)return;
    const scene=game.scenes.active;if(!initialized(scene))return;
    const s=stateFor(scene),t=now();
    if(!s.autoThunder)nextThunder=0;else if(!nextThunder)nextThunder=t+25000+Math.random()*45000;else if(t>=nextThunder){nextThunder=t+25000+Math.random()*45000;trigger(null,"lightning",0,scene).catch(e=>console.warn(MOD,e));return;}
    if(!s.autoNature||s.fx.rain)nextNature=0;else if(!nextNature)nextNature=t+45000+Math.random()*105000;else if(t>=nextNature){nextNature=t+45000+Math.random()*105000;const list=s.mood==="night"?["wolf","owl","twig","rustle"]:["raven","wings","twig","rustle"];trigger(list[Math.floor(Math.random()*list.length)],"sound",0,scene).catch(e=>console.warn(MOD,e));}
  }
  // Old Adventure packs used a 100 px gridless scene. Calibrate only this module's new imports.
  Hooks.on("preCreateScene",(scene)=>{
    if(!managed(scene)||scene.width!==W||scene.height!==H)return;
    const source=scene.toObject();
    const bg=source.background;
    const background=bg&&/^modules\/satoshi-clearing\/assets\/media\/(day|night)_(empty|unlit|lit)\.png$/.test(bg.src??"")?{...bg,src:bg.src.replace(/\.png$/,".webp")}:bg;
    scene.updateSource({background,grid:{...source.grid,type:CONST.GRID_TYPES.SQUARE,size:200,distance:5,units:"ft",style:"solidLines",thickness:1,alpha:.2},sounds:(source.sounds??[]).map(d=>d.flags?.[MOD]?.managed?{...d,radius:(d.flags[MOD].key==="campfire"?780:Math.hypot(W,H))*5/200}:d)});
  });
  Hooks.once("init",()=>{game.modules.get(MOD).api={version:"0.3.1",revision:"final-0.3.1",open,createOrOpen,preset,trigger,calibrateGrid,calibrateAll,status:()=>({scene:currentScene()?.name,managed:initialized(currentScene()),state:initialized(currentScene())?stateFor(currentScene()):null,runtime:!!runtime})};});
  Hooks.on("canvasReady",()=>{nextNature=nextThunder=0;sync();refresh();});Hooks.on("canvasTearDown",()=>{teardown();nextNature=nextThunder=0;});
  Hooks.on("updateScene",(scene,changes)=>{if(scene.id===currentScene()?.id&&(changes.flags?.[MOD]!==undefined||changes.background!==undefined)){sync();if(!busy)refresh();}});
  Hooks.once("ready",()=>{director().registerProvider({id:MOD,title:"Поляна трёх троп",matches:initialized,render:renderProvider,bind:bindProvider});if(currentScene())sync();if(game.user.isGM&&!timer)timer=setInterval(automatic,4000);});
})();
