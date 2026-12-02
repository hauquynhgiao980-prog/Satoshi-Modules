// Satoshi FX 0.2.1 + sunlight-1; Foundry 13 / PIXI 7
function validatePreset(p) {
  const err = [];
  const finite = (n,min,max) => typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;
  const types = ["foliage","particles","fog","glow","wander"];
  if (!p || typeof p!=="object" || Array.isArray(p)) return ["preset must be an object"];
  if (p.version!==1) err.push("version must be 1");
  if (!Array.isArray(p.resolution)||p.resolution.length!==2||!p.resolution.every(n=>Number.isInteger(n)&&n>0&&n<=16384)) err.push("invalid resolution");
  if (!p.anchors || typeof p.anchors!=="object" || Array.isArray(p.anchors)) err.push("anchors required");
  else for (const [k,v] of Object.entries(p.anchors)) if (!Array.isArray(v)||v.length!==2||!v.every(n=>finite(n,0,16384))||!Array.isArray(p.resolution)||!p.resolution.every((n,i)=>v[i]<=n)) err.push("invalid anchor "+k);
  if (!Array.isArray(p.effects)||p.effects.length>40) return [...err,"effects must be an array of at most 40 entries"];
  const ids=new Set();
  for(const e of p.effects){
    if (!e||typeof e!=="object"||typeof e.id!=="string"||!e.id||ids.has(e.id)){err.push("effect id missing or duplicate");continue;} ids.add(e.id);
    if(!types.includes(e.type))err.push(e.id+": unknown type");
    if(e.anchor&&!Object.hasOwn(p.anchors??{},e.anchor))err.push(e.id+": unknown anchor");
    if(e.when&&(!["day","night"].includes(e.when)&&e.when!=="burning"))err.push(e.id+": invalid condition");
    for(const [k,min,max] of [["alpha",0,1],["amplitude",0,8],["count",0,200],["rate",0,40],["radius",1,5000],["speed",0,200],["size",1,150]])if(e[k]!==undefined&&!finite(e[k],min,max))err.push(e.id+": invalid "+k);
    if(e.type==="particles"&&!["leaf","spark","firefly","dust"].includes(e.kind))err.push(e.id+": invalid particle kind");
    if(e.type==="foliage"&&(!Array.isArray(e.polygons)||e.polygons.length>40||e.polygons.some(poly=>!Array.isArray(poly)||poly.length<3||poly.length>100||poly.some(pt=>!Array.isArray(pt)||pt.length!==2||!pt.every((n,i)=>finite(n,0,p.resolution?.[i]??0))))))err.push(e.id+": invalid polygons");
    if(e.type==="wander"&&e.texture!==undefined&&(!/^modules\/[a-zA-Z0-9._/-]+\.(webp|png)$/i.test(e.texture)||e.texture.includes("..")))err.push(e.id+": invalid texture");
  }
  return err;
}
function validateState(s){
  if(!s||typeof s!=="object"||Array.isArray(s))throw Error("Invalid state");
  const out={mood:"day",wind:0.25,direction:35,fog:0.15,fire:false,wildlife:true};
  for(const [k,v] of Object.entries(s)){
    if(k==="mood"&&["day","night"].includes(v))out[k]=v;
    else if(["wind","fog"].includes(k)&&typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1)out[k]=v;
    else if(k==="direction"&&typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=360)out[k]=v;
    else if(["fire","wildlife"].includes(k)&&typeof v==="boolean")out[k]=v;
    else throw Error("Invalid state field: "+k);
  }
  return out;
}
(function install(){
  const MOD="satoshi-fx", TAU=Math.PI*2;
  const VERT=`
precision highp float;
attribute vec2 aVertexPosition; attribute vec2 aUvs;
uniform mat3 translationMatrix; uniform mat3 projectionMatrix;
varying vec2 vUv;
void main(){vUv=aUvs;gl_Position=vec4((projectionMatrix*translationMatrix*vec3(aVertexPosition,1.0)).xy,0.0,1.0);}`;
  const WIND=`
precision highp float;
varying vec2 vUv;
uniform sampler2D uMap; uniform sampler2D uMask;
uniform vec2 uSize; uniform vec2 uDir;
uniform float uTime; uniform float uWind; uniform float uAmp;
void main(){
 float m=texture2D(uMask,vUv).a;
 if(m<0.003){gl_FragColor=vec4(0.0);return;}
 vec2 p=vUv*uSize;
 float t=uTime;
 float phase=dot(p,vec2(.009,.013));
 float a=sin(phase+t*1.570796);
 float b=sin(phase*2.7+t*3.665191);
 float gust=.68+.32*sin(t*.523599+dot(p,vec2(.0021,.0013)));
 vec2 flow=uDir*(.70*a+.20*b)+vec2(-uDir.y,uDir.x)*(.29*a-.13*b);
 vec2 delta=flow*(uAmp*sqrt(clamp(uWind,0.,1.))*gust*m)/uSize;
 vec2 uv=clamp(vUv+delta,vec2(.0001),vec2(.9999));
 vec4 c=texture2D(uMap,uv);
 gl_FragColor=vec4(c.rgb*m,c.a*m);
}`;
  const FOG=`
precision mediump float;
varying vec2 vUv; uniform float uTime;uniform float uAlpha;uniform vec2 uDir;uniform float uWind;uniform vec3 uColor;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*4375.1);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);}
float f(vec2 p){return .57*n(p)+.28*n(p*2.04+13.)+.15*n(p*4.09-9.);}
void main(){vec2 p=vUv*vec2(6.5,5.);vec2 d=uDir*uTime*(.018+.12*uWind);
 float a=f(p-d+vec2(0.,n(p*.6+d*.3)*1.5));
 float edge=smoothstep(0.,.11,vUv.x)*smoothstep(0.,.11,1.-vUv.x)*smoothstep(0.,.11,vUv.y)*smoothstep(0.,.11,1.-vUv.y);
 float k=smoothstep(.35,.8,a)*edge*uAlpha;
 gl_FragColor=vec4(uColor*k,k);
}`;
  const GLOW=`
precision mediump float;
varying vec2 vUv;uniform vec3 uColor;uniform float uTime;uniform float uAlpha;
void main(){vec2 p=(vUv-.5)*2.;float r=length(p);
 float w=.80+.10*sin(uTime*7.1)+.07*sin(uTime*11.3+2.)+.03*sin(uTime*23.);
 float a=exp(-r*r*5.2)*smoothstep(0.,.24,1.-r)*w*uAlpha;
 gl_FragColor=vec4(uColor*a,a);}`;
  let current=null,serial=0,local=null;
  const rnd=(a,b)=>a+Math.random()*(b-a);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const color=s=>{const n=parseInt(String(s??"#ffffff").replace("#",""),16);return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];};
  const condition=(e,s)=>!e.when||(e.when==="burning"?s.fire:e.when===s.mood);
  const P=()=>globalThis.PIXI;
  const windDir=s=>[Math.cos(s.direction*Math.PI/180),Math.sin(s.direction*Math.PI/180)];
  function mesh(fragment,uniforms,x,y,w,h,add=false){
    const pix=P();
    const geometry=new pix.Geometry().addAttribute("aVertexPosition",new Float32Array([0,0,w,0,w,h,0,h]),2).addAttribute("aUvs",new Float32Array([0,0,1,0,1,1,0,1]),2).addIndex([0,1,2,0,2,3]);
    const shader=new pix.Shader(pix.Program.from(VERT,fragment),uniforms);
    const m=new pix.Mesh(geometry,shader);m.position.set(x,y);
    if(add)m.blendMode=pix.BLEND_MODES.ADD;
    return m;
  }
  function texCanvas(w,h,draw,owned){
    const c=document.createElement("canvas");c.width=w;c.height=h;draw(c.getContext("2d"),w,h);
    const t=P().Texture.from(c);owned.push(t);return t;
  }
  function makeMask(w,h,polys,owned){
    return texCanvas(w,h,(g)=>{
      const c=document.createElement("canvas");c.width=w;c.height=h;
      const m=c.getContext("2d");m.fillStyle="#fff";m.strokeStyle="#fff";m.lineWidth=22;m.lineJoin="round";
      for(const poly of polys){m.globalCompositeOperation="source-over";m.beginPath();poly.forEach(([x,y],i)=>i?m.lineTo(x,y):m.moveTo(x,y));m.closePath();m.fill();m.globalCompositeOperation="destination-out";m.stroke();}
      g.filter="blur(7px)";g.drawImage(c,0,0);g.filter="none";
      c.width=c.height=1;
    },owned);
  }
  function particleTexture(kind,owned){
    return texCanvas(64,64,(g)=>{
      if(kind==="leaf"){
        g.save();g.translate(32,32);g.rotate(-.5);g.beginPath();g.moveTo(-23,0);g.quadraticCurveTo(-3,-25,23,0);g.quadraticCurveTo(-3,25,-23,0);g.fillStyle="#ffffff";g.fill();g.strokeStyle="#76846b";g.lineWidth=2;g.beginPath();g.moveTo(-21,0);g.lineTo(22,0);g.stroke();g.restore();
      }else if(kind==="moth"){
        g.fillStyle="#fff";g.beginPath();g.ellipse(20,30,17,11,-.5,0,TAU);g.ellipse(44,30,17,11,.5,0,TAU);g.fill();g.fillStyle="#9f9b83";g.fillRect(30,18,4,26);
      }else{
        const r=g.createRadialGradient(32,32,1,32,32,32);r.addColorStop(0,"rgba(255,255,255,1)");r.addColorStop(.15,"rgba(255,255,255,.95)");r.addColorStop(.45,"rgba(255,255,255,.24)");r.addColorStop(1,"rgba(255,255,255,0)");g.fillStyle=r;g.fillRect(0,0,64,64);
      }
    },owned);
  }
  function addParticles(e,ctx){
    const {root,owned,updates,w,h,ox,oy,preset,state}=ctx;
    const pix=P(),kind=e.kind,texture=particleTexture(kind,owned);
    const group=new pix.Container();root.addChild(group);
    const count=Math.floor(e.count??(kind==="spark"?72:24)), rate=e.rate??12;
    const pool=[];
    const anchor=preset.anchors[e.anchor]??[w/2,h/2];
    let acc=0;
    for(let i=0;i<count;i++){
      const s=new pix.Sprite(texture);s.anchor.set(.5);s.visible=false;
      if(kind==="spark"||kind==="firefly")s.blendMode=pix.BLEND_MODES.ADD;
      group.addChild(s);pool.push({s,age:1,life:0});
    }
    function spawn(p,initial=false){
      const size=e.size??(kind==="leaf"?14:kind==="spark"?12:18);
      const s=p.s; const ang=rnd(0,TAU); const radius=e.radius??160;
      if(kind==="spark"){p.x=anchor[0]+rnd(-36,36);p.y=anchor[1]+rnd(-36,36);p.vx=Math.cos(ang)*rnd(15,48);p.vy=Math.sin(ang)*rnd(15,48);p.life=rnd(.7,2.1);s.tint=Math.random()<.25?0xffefb4:0xff9a42;}
      else if(kind==="firefly"){p.x=rnd(w*.12,w*.88);p.y=rnd(h*.15,h*.86);p.vx=rnd(-8,8);p.vy=rnd(-8,8);p.life=rnd(5,14);s.tint=0xd7f88f;}
      else {p.x=rnd(0,w);p.y=rnd(0,h);p.vx=rnd(-9,9);p.vy=rnd(-9,9);p.life=rnd(5,12);s.tint=kind==="leaf"?[0x8e9e59,0xa6a45e,0x80683c,0x718747][Math.floor(rnd(0,4))]:0xe7d6a5;}
      p.age=initial?rnd(0,p.life*.65):0;p.phase=rnd(0,TAU);p.size=size*rnd(.6,1.25);p.spin=rnd(-1.3,1.3);s.rotation=rnd(0,TAU);s.visible=true;s.position.set(ox+p.x,oy+p.y);s.width=p.size;s.height=p.size;s.alpha=0;
    }
    if(kind!=="spark")pool.forEach(p=>spawn(p,true));
    updates.push((t,dt)=>{
      const s0=state,active=condition(e,s0)&&(kind!=="firefly"||s0.wildlife);
      if(!active){group.visible=false;for(const p of pool){p.life=0;p.s.visible=false;}acc=0;return;}
      group.visible=true;
      const dir=windDir(s0), speed=(e.speed??45)*s0.wind;
      if(kind==="spark"){acc=Math.min(count,acc+rate*dt);while(acc>=1){const p=pool.find(p=>p.age>=p.life);if(!p){acc=0;break;}spawn(p);acc--;}}
      for(const p of pool){
        if(p.age>=p.life){if(kind==="spark"){p.s.visible=false;continue;}spawn(p);}
        p.age+=dt;
        const k=clamp(p.age/p.life,0,1),fade=Math.min(1,k*6,(1-k)*4),sw=Math.sin(t*1.7+p.phase);
        p.x+=(p.vx+dir[0]*speed+sw*(kind==="spark"?9:7))*dt;
        p.y+=(p.vy+dir[1]*speed+Math.cos(t*1.2+p.phase)*6)*dt;
        if(kind!=="spark"){p.x=(p.x+w)%w;p.y=(p.y+h)%h;}
        const sp=p.s;sp.position.set(ox+p.x,oy+p.y);sp.rotation+=p.spin*dt;
        sp.alpha=(e.alpha??.8)*fade*(kind==="firefly"?.2+.8*Math.pow(.5+.5*sw,3):1);
        sp.width=p.size*(kind==="spark"?1-.4*k:1);sp.height=sp.width*(kind==="leaf"?.45+.55*Math.abs(Math.sin(t*3+p.phase)):1);
      }
    });
  }
  function addWander(e,ctx,texture){
    const {root,updates,owned,w,h,ox,oy,state}=ctx;
    const pix=P(),s=new pix.Sprite(texture??particleTexture("moth",owned));s.anchor.set(.5);root.addChild(s);
    const center=ctx.preset.anchors[e.anchor]??[w/2,h/2],rad=e.radius??200,size=e.size??22;
    let x=center[0],y=center[1],tx=x,ty=y,wait=0;
    updates.push((t,dt)=>{
      s.visible=state.wildlife&&condition(e,state);
      if(!s.visible)return;
      const dx=tx-x,dy=ty-y,d=Math.hypot(dx,dy);
      if(d<5){wait-=dt;if(wait<=0){const a=rnd(0,TAU),r=rnd(20,rad);tx=clamp(center[0]+Math.cos(a)*r,0,w);ty=clamp(center[1]+Math.sin(a)*r,0,h);wait=rnd(.5,2.5);}}
      else {const step=Math.min(d,(e.speed??32)*dt);x+=dx/d*step;y+=dy/d*step;s.rotation=Math.atan2(dy,dx)+Math.PI/2;}
      s.position.set(ox+x,oy+y);s.width=size*(texture?1:.55+.45*Math.abs(Math.sin(t*15)));s.height=size;s.alpha=e.alpha??.7;
    });
  }
  function destroy(){
    const c=current;current=null;if(!c)return;
    try{c.ticker.remove(c.tick);}catch{}
    try{c.root.parent?.removeChild(c.root);c.root.destroy({children:true});}catch{}
    for(const tex of c.owned)try{tex.destroy(true);}catch{}
  }
  function build(scene,preset,state,resources){
    const pix=P(),w=preset.resolution[0],h=preset.resolution[1],d=canvas.dimensions,ox=d.sceneX??0,oy=d.sceneY??0;
    const root=new pix.Container();root.eventMode="none";root.interactiveChildren=false;
    root.name="satoshi-fx-ground";root.elevation=0;root.sortLayer=foundry.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS?.TILES??500;root.sort=-20;root.zIndex=0;
    const owned=[],updates=[],ctx={root,owned,updates,w,h,ox,oy,preset,state};
    let clock=0;
    const ticker=canvas.app.ticker,tick=()=>{const dt=Math.min(.1,(ticker.deltaMS||16.7)/1000);clock+=dt;for(const f of updates)f(clock,dt);};
    try {
      for(const e of preset.effects){
        if(e.type==="foliage"){
          if(!resources.map)continue;
          const mask=makeMask(w,h,e.polygons,owned);
          const u={uMap:resources.map,uMask:mask,uSize:[w,h],uDir:windDir(state),uTime:0,uWind:0,uAmp:e.amplitude??3};
          const m=mesh(WIND,u,ox,oy,w,h);root.addChild(m);
          updates.push(t=>{m.visible=condition(e,state)&&state.wind>0.001;u.uTime=t;u.uDir=windDir(state);u.uWind=state.wind;});
        }else if(e.type==="fog"){
          const u={uTime:0,uAlpha:0,uDir:windDir(state),uWind:state.wind,uColor:color(e.color??"#b1bdc5")};
          const m=mesh(FOG,u,ox,oy,w,h);root.addChild(m);
          updates.push(t=>{m.visible=condition(e,state)&&state.fog>0.001;u.uTime=t;u.uAlpha=(e.alpha??.35)*state.fog;u.uDir=windDir(state);u.uWind=state.wind;});
        }else if(e.type==="glow"){
          const a=preset.anchors[e.anchor]??[w/2,h/2],r=e.radius??200,u={uColor:color(e.color??"#ff9840"),uTime:0,uAlpha:e.alpha??.2};
          const m=mesh(GLOW,u,ox+a[0]-r,oy+a[1]-r,r*2,r*2,true);root.addChild(m);
          updates.push(t=>{m.visible=condition(e,state)&&state.mood==="night";u.uTime=t;});
        }else if(e.type==="particles")addParticles(e,ctx);
        else if(e.type==="wander")addWander(e,ctx,resources.sprites[e.id]);
      }
      canvas.primary.addChild(root);canvas.primary.sortDirty=true;
      ticker.add(tick);
      current={sceneId:scene.id,preset,state,root,ticker,tick,owned};
    }catch(error){try{root.destroy({children:true});}catch{};for(const tex of owned)try{tex.destroy(true);}catch{};throw error;}
  }
  async function sync(){
    const ticket=++serial;
    const scene=globalThis.canvas?.ready?canvas.scene:null;
    const conf=local&&local.sceneId===scene?.id?local.conf:scene?.getFlag(MOD,"config");
    if(!scene||!conf||!canvas.primary||!P()){destroy();return;}
    let preset=conf.preset;
    // Existing imported scenes contain an embedded copy of the old preset. Migrate
    // only the known stock effects in memory; retain custom effects and flags.
    if(preset?.id==="three-trails-clearing"&&preset.revision!=="sunlight-1"){
      const stock=await getPreset("clearing");
      if(ticket!==serial)return;
      const canopy=stock.effects.find(e=>e.id==="canopies");
      preset={...preset,revision:stock.revision,effects:preset.effects.filter(e=>e.id!=="fallen-leaves").map(e=>e.id==="canopies"?{...e,polygons:canopy.polygons,amplitude:canopy.amplitude}:e)};
    }
    const errors=validatePreset(preset);
    if(errors.length){destroy();throw Error(errors.join("; "));}
    if(scene.width!==preset.resolution[0]||scene.height!==preset.resolution[1]){destroy();throw Error("Scene dimensions must match SFX resolution exactly");}
    const state=validateState(conf.state??{});
    const backgroundKey=JSON.stringify(scene.background??{});
    if(current?.sceneId===scene.id&&current.backgroundKey===backgroundKey&&JSON.stringify(current.preset)===JSON.stringify(preset)){Object.assign(current.state,state);return;}
    destroy();
    const resources={map:null,sprites:{}};
    if(preset.effects.some(e=>e.type==="foliage")){
      const bg=scene.background,src=bg?.src;
      if(!src||!/\.(png|webp|jpe?g)(?:\?.*)?$/i.test(src)||Number(bg.offsetX??0)!==0||Number(bg.offsetY??0)!==0||Number(bg.scaleX??1)!==1||Number(bg.scaleY??1)!==1||Number(bg.rotation??0)!==0){console.warn(MOD,"Foliage skipped: requires a static background without offsets");}
      else {
        try{
          const texture=await P().Assets.load(src);
          if(texture.orig?.width===preset.resolution[0]&&texture.orig?.height===preset.resolution[1])resources.map=texture;
          else console.warn(MOD,"Foliage skipped: texture dimensions do not match");
        }catch(error){console.warn(MOD,"Foliage skipped: background loading failed",error);}
      }
    }
    for(const e of preset.effects.filter(e=>e.type==="wander"&&e.texture)){try{resources.sprites[e.id]=await P().Assets.load(e.texture);}catch(error){console.warn(MOD,"Sprite skipped; using procedural moth",error);}}
    if(ticket!==serial||!canvas.ready||canvas.scene.id!==scene.id)return;
    build(scene,preset,state,resources);
    current.backgroundKey=backgroundKey;
  }
  const safeSync=()=>sync().catch(error=>{console.error(MOD,error);});
  function requireScene(gm=true){if(gm&&!game.user.isGM)throw Error("GM only");if(!canvas.ready||!canvas.scene)throw Error("Open a scene first");return canvas.scene;}
  async function getPreset(name="clearing"){
    if(name!=="clearing")throw Error("Unknown bundled preset");
    const r=await fetch(foundry.utils.getRoute("modules/"+MOD+"/presets/clearing.json")+"?rev=sunlight-1");if(!r.ok)throw Error("Cannot load preset: "+r.status);return r.json();
  }
  function checked(preset,state,scene){
    const errors=validatePreset(preset);if(errors.length)throw Error(errors.join("; "));
    if(scene.width!==preset.resolution[0]||scene.height!==preset.resolution[1])throw Error("Scene must be "+preset.resolution.join(" x ")+" px; no resizing performed");
    return {preset,state:validateState(state??{})};
  }
  const api={
    version:"0.2.1",revision:"sunlight-1",validate:validatePreset,getPreset,
    async preview(preset="clearing",state={}){
      const scene=requireScene();const p=typeof preset==="string"?await getPreset(preset):preset;
      if(canvas.scene?.id!==scene.id)throw Error("Scene changed");
      local={sceneId:scene.id,conf:checked(p,state,scene)};await sync();return api.status();
    },
    async stopPreview(){local=null;await sync();},
    async apply(preset="clearing",state={}){
      const scene=requireScene();const p=typeof preset==="string"?await getPreset(preset):preset;
      if(canvas.scene?.id!==scene.id)throw Error("Scene changed");
      local=null;await scene.setFlag(MOD,"config",checked(p,state,scene));await sync();return api.status();
    },
    async setState(patch){
      const scene=requireScene();const config=local?.sceneId===scene.id?local.conf:scene.getFlag(MOD,"config");
      if(!config)throw Error("Apply or preview a preset first");
      const state=validateState({...config.state,...patch});
      if(local?.sceneId===scene.id)local.conf={...config,state};
      else await scene.setFlag(MOD,"config",{...config,state});
      await sync();return api.status();
    },
    async clear(){const scene=requireScene();local=null;await scene.unsetFlag(MOD,"config");await sync();},
    status(){return {active:!!current,sceneId:current?.sceneId??null,preview:!!local,state:current?{...current.state}:null,effects:current?.preset.effects.map(e=>e.id)??[]};}
  };
  Hooks.once("init",()=>{game.modules.get(MOD).api=api;});
  Hooks.on("canvasReady",()=>{local=null;safeSync();});
  Hooks.on("canvasTearDown",()=>{++serial;local=null;destroy();});
  Hooks.on("updateScene",(scene,changes)=>{if(scene.id===globalThis.canvas?.scene?.id&&(changes.flags?.[MOD]!==undefined||changes.background!==undefined||changes.width!==undefined||changes.height!==undefined))safeSync();});
})();
