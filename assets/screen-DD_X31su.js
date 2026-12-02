import{M as C,C as $,B as A,P as v,a as N,r as D,d as G,b as H,c as F,l as J}from"./engine-B4fBy5vn.js";const S="tadpang-board-brand",O="tadpang-board-draft",P="tadpang-board-speed";let h=1.1;try{h=Math.min(1.5,Math.max(1,Number(localStorage.getItem(P))||1.1))}catch{}const E="นับข้อ",R={dots:"จุด",grid:"ตาราง",lines:"เส้น",plain:"เรียบ",notebook:"สมุด",cork:"บอร์ดไม้ก๊อก",waves:"คลื่น",confetti:"กระดาษสี",halftone:"ฮาล์ฟโทน",rays:"แสง",checker:"ตาหมากรุก",zigzag:"ซิกแซก"},j={card:"การ์ดติดเทป",note:"โพสต์อิท",notebook:"หน้าสมุด",torn:"กระดาษฉีก",bubble:"กล่องคำพูด"},L={blob:"ก้อนกลม",cat:"แมว",bear:"หมี",robot:"หุ่นยนต์",chick:"ลูกเจี๊ยบ",ghost:"ผีน้อย"},k=["calm","happy","worry","shock","smart"],_={cream:"ครีม",mint:"มิ้นต์",sky:"ฟ้า",peach:"พีช",lilac:"ลาเวนเดอร์",night:"กลางคืน"},u={topic:"",count:3};try{Object.assign(u,JSON.parse(localStorage.getItem(O)||"{}"))}catch{}const M=()=>{try{localStorage.setItem(O,JSON.stringify(u))}catch{}},b=a=>Math.floor(Math.random()*a),e={series:E,palette:Object.keys(v)[b(Object.keys(v).length)],bg:A[b(A.length)],card:$[b($.length)],char:Math.random()<.5?"person":"mascot",seed:b(1e5),base:0,mascot:{kind:C[b(C.length)],color:b(N.length)}};try{Object.assign(e,JSON.parse(localStorage.getItem(S)||"{}"))}catch{}const n=()=>{try{localStorage.setItem(S,JSON.stringify(e))}catch{}};e.base||(e.base=e.seed,n());const I=()=>({series:e.series||E,palette:e.palette,bg:e.bg,card:e.card,look:e.char==="mascot"?{...e.mascot}:e.seed});function K(a="",s=3){const l=Math.max(3,Math.min(7,Number(s)||3)),r=Array.from({length:l},(t,o)=>o===0?'"ข้อแรก"':o===l-1?'"ข้อสุดท้าย"':`"ข้อที่ ${o+1}"`).join(" ");return`ช่วยเขียนบทพูดหน้ากล้อง สำหรับคลิปสั้นแนวตั้ง (TikTok/Reels) แบบ "นับข้อ" ยาวราว ${30+l*10}-${45+l*12} วินาที
หัวข้อ: ${a||"[ใส่หัวข้อ เช่น 3 นิสัยทำแบตมือถือพัง / 5 สิ่งที่ต้องเช็กก่อนซื้อประกันสุขภาพ]"}
จำนวนข้อ: ${l} ข้อ

ค้นข้อมูลจริงก่อนเขียน แล้วเขียนตามโครงนี้ให้ครบตามลำดับ:
1. ฮุก 1-2 ประโยค: คำถามหรือเรื่องน่าแปลกใจ ห้ามทักทาย ห้ามแนะนำตัว
2. บอกจำนวนข้อ เช่น "วันนี้มี ${l} เรื่องที่อยากบอก"
3. แต่ละข้อขึ้นต้นด้วยคำว่า ${r} ตามด้วยชื่อข้อสั้นๆ แล้วต่อด้วยเหตุผลหรือตัวอย่าง 1-2 ประโยค
4. สรุป: ขึ้นต้นด้วย "สรุป" แล้วไล่ทุกข้อสั้นๆ
5. ปิดด้วยคำถามชวนคอมเมนต์ 1 ประโยค

กติกา:
- ภาษาพูดเป็นกันเอง ประโยคสั้น อ่านออกเสียงง่าย (บทนี้จะเอาไปพูดหน้ากล้อง)
- ตัวเลขเขียนเป็นเลขอารบิก ใช้เฉพาะข้อมูลจริง ห้ามแต่งตัวเลข
- เรื่องเงิน ประกัน สุขภาพ ห้ามการันตี ห้ามบอกให้ซื้อ ห้ามเอ่ยชื่อแบรนด์จริง
- ตอบเป็นบรรทัดละประโยค ไม่ต้องมีหัวข้อ เลขข้อ คำอธิบายภาพ หรือเครื่องหมาย **
- ท้ายสุดเว้น 1 บรรทัด แล้วเขียน "แหล่งข้อมูล: ..." สั้นๆ (ส่วนนี้ไม่ต้องพูด)`}let d=null;function U(a){d=a,a.innerHTML=`
    <div class="card themeIntro">
      <div class="themeHero" aria-hidden="true">📋</div>
      <div>
        <b>พูดหน้ากล้องเป็นข้อๆ แอปทำบอร์ดให้</b>
        <ul class="muted small">
          <li>บนจอเป็นบอร์ด "ข้อ 1, 2, 3" มีไอคอน สติกเกอร์ และตัวการ์ตูนประจำช่อง</li>
          <li>ล่างจอเป็นคลิปคุณพูด ตัดช่วงเงียบให้ ซับขึ้นเอง</li>
          <li>เหมาะกับ "3 นิสัย...", "5 สิ่งที่ต้องเช็ก...", "4 สัญญาณ..."</li>
        </ul>
      </div>
    </div>

    <details class="card aiHelp" id="bdBrandBox">
      <summary><b>🎨 หน้าตาช่องของคุณ</b> <span class="muted small" id="bdBrandSum"></span></summary>
      <div class="wiBrand">
        <canvas id="bdPreview" class="wiPreview" width="270" height="480" aria-label="ตัวอย่างหน้าตาคลิป"></canvas>
        <div class="wiBrandForm">
          <label class="label" for="bdSeries">ชื่อซีรีส์</label>
          <input id="bdSeries" class="field" type="text" maxlength="24" />
          <div class="muted small">ขึ้นเล็กๆ บนบอร์ด</div>
        </div>
      </div>
      <div class="labelRow"><div class="label">ตัวการ์ตูนประจำช่อง</div><button type="button" class="pill ghost" id="bdShuffle">🎲 สุ่มชุดใหม่</button></div>
      <div class="wiCast" id="bdCast" role="radiogroup" aria-label="ตัวการ์ตูน"></div>
      <div class="voiceRow" id="bdMascotColors" role="radiogroup" aria-label="สีมาสคอต"></div>
      <div class="label">สี</div>
      <div class="voiceRow" id="bdPalettes" role="radiogroup" aria-label="สีของช่อง"></div>
      <div class="label">ลายพื้น</div>
      <div class="voiceRow" id="bdBgs" role="radiogroup" aria-label="ลายพื้น"></div>
      <div class="label">การ์ด</div>
      <div class="voiceRow" id="bdCards" role="radiogroup" aria-label="แบบการ์ด"></div>
      <div class="muted small">ตั้งครั้งเดียว ใช้ทุกคลิป คนดูจะจำช่องได้ (เก็บไว้ในเครื่องนี้)</div>
    </details>

    <details class="card aiHelp" id="bdAi">
      <summary><b>✨ ให้ Gemini เขียนบทไว้พูด</b> <span class="muted small">ฟรี ใช้แอป Gemini ของคุณ</span></summary>
      <ol class="small">
        <li>พิมพ์หัวข้อ เลือกจำนวนข้อ แล้วกด <b>คัดลอกคำสั่ง</b></li>
        <li>เปิด Gemini วางคำสั่ง แล้วส่ง</li>
        <li>เอาบทที่ได้ไป <b>อ่านพูดหน้ากล้อง</b> (ไม่ต้องคัดลอกกลับมา แอปฟังจากคลิปเอง)</li>
        <li>กลับมากด <b>เลือกคลิปที่อัดแล้ว</b></li>
      </ol>
      <label class="sr" for="bdTopic">หัวข้อ</label>
      <input id="bdTopic" class="field" type="text" maxlength="120" placeholder="หัวข้อ เช่น 3 นิสัยทำแบตมือถือพัง" />
      <div class="label">จำนวนข้อ</div>
      <div class="voiceRow" id="bdCount" role="radiogroup" aria-label="จำนวนข้อ">
        ${[3,4,5,6,7].map(t=>`<button type="button" class="voiceBtn" role="radio" data-n="${t}">${t} ข้อ</button>`).join("")}
      </div>
      <div class="row2">
        <button type="button" class="secBtn" id="bdCopyPrompt">📋 คัดลอกคำสั่ง</button>
        <a class="secBtn" href="https://gemini.google.com/app" target="_blank" rel="noopener">เปิด Gemini ↗</a>
      </div>
      <textarea id="bdPromptText" class="field" rows="8" readonly hidden aria-label="คำสั่งสำหรับ Gemini"></textarea>
    </details>

    <div class="card">
      <div class="labelRow"><label class="label" for="bdSpeed">ความเร็วคลิป</label><b id="bdSpeedVal"></b></div>
      <input id="bdSpeed" type="range" min="1" max="1.5" step="0.05" />
      <div class="muted small">คนพูดช้าเร่งได้มากหน่อย คนพูดเร็วใช้ 1.0-1.1 (จำไว้ให้ครั้งหน้า) · เลือกได้หลายคลิป แอปต่อกันให้</div>
    </div>

    <details class="tip" open>
      <summary>พูดยังไงให้บอร์ดออกมาสวย</summary>
      <div>
        • พูดคำว่า <b>"ข้อแรก" "ข้อที่ 2" "ข้อสุดท้าย"</b> ให้ชัด แอปแบ่งข้อจากคำเหล่านี้<br />
        • บอกก่อนว่ามีกี่ข้อ ("วันนี้มี 3 เรื่อง") และปิดด้วย "สรุป..." กับชวนคอมเมนต์<br />
        • ถ่ายแนวตั้ง หน้าอยู่กลางจอ ข้อละ 6-15 วิ ทั้งคลิป 3-7 ข้อ<br />
        • บนจอขึ้นเฉพาะคำและตัวเลขที่คุณพูดจริง พูดผิดตัดทิ้งได้ในหน้าแก้ซับ<br />
        • เปิดบทไว้อีกเครื่อง หรือจำเป็นข้อๆ แล้วพูดเป็นภาษาตัวเองจะดูเป็นธรรมชาติกว่า
      </div>
    </details>
  `;const s=a.querySelector("#bdTopic");s.value=u.topic||"",s.oninput=()=>{u.topic=s.value,M(),q()},a.querySelectorAll("[data-n]").forEach(t=>t.onclick=()=>{u.count=Number(t.dataset.n),M(),B(),q()}),B(),a.querySelector("#bdCopyPrompt").onclick=async t=>{const o=t.currentTarget,c=K(s.value.trim(),u.count);try{await navigator.clipboard.writeText(c),o.textContent="✅ คัดลอกแล้ว ไปวางใน Gemini"}catch{const m=a.querySelector("#bdPromptText");m.hidden=!1,m.value=c,m.focus(),m.select(),o.textContent="กดค้างที่ข้อความด้านล่าง แล้วคัดลอก"}};const l=a.querySelector("#bdSpeed"),r=()=>{a.querySelector("#bdSpeedVal").textContent=`x${h.toFixed(2).replace(/0$/,"")}`};if(l.value=h,l.oninput=()=>{h=Number(l.value);try{localStorage.setItem(P,String(h))}catch{}r()},r(),Y(a),!localStorage.getItem(S+"-seen")){a.querySelector("#bdBrandBox").open=!0;try{localStorage.setItem(S+"-seen","1")}catch{}}}const q=()=>{const a=d?.querySelector("#bdCopyPrompt");a&&(a.textContent="📋 คัดลอกคำสั่ง")};function B(){d.querySelectorAll("[data-n]").forEach(a=>{const s=Number(a.dataset.n)===Number(u.count);a.classList.toggle("on",s),a.setAttribute("aria-checked",String(s))})}function T(a,s,l,r,t){a.innerHTML=s.map(o=>`<button type="button" class="voiceBtn" role="radio" data-${l}="${o}">${r[o]||o}</button>`).join(""),a.querySelectorAll(`[data-${l}]`).forEach(o=>o.onclick=()=>t(o.dataset[l]))}function Y(a){const s=a.querySelector("#bdSeries");s.value=e.series,s.oninput=()=>{e.series=s.value.trim()||E,n(),y()},a.querySelector("#bdShuffle").onclick=()=>{e.base=b(1e6),n(),g()};const l=a.querySelector("#bdPalettes");l.innerHTML=Object.entries(v).map(([t,o])=>`<button type="button" class="voiceBtn swatch" role="radio" data-pal="${t}"><span class="dot" style="background:${o.bg};border-color:${o.hot}"></span>${_[t]||t}</button>`).join(""),l.querySelectorAll("[data-pal]").forEach(t=>t.onclick=()=>{e.palette=t.dataset.pal,n(),g()}),T(a.querySelector("#bdBgs"),A,"bg",R,t=>{e.bg=t,n(),y()}),T(a.querySelector("#bdCards"),$,"card",j,t=>{e.card=t,n(),y()});const r=a.querySelector("#bdMascotColors");r.innerHTML=N.map((t,o)=>`<button type="button" class="voiceBtn swatch" role="radio" data-mc="${o}" aria-label="สีมาสคอตแบบที่ ${o+1}"><span class="dot" style="background:${t};border-color:#222"></span></button>`).join(""),r.querySelectorAll("[data-mc]").forEach(t=>t.onclick=()=>{e.mascot.color=Number(t.dataset.mc),e.char="mascot",n(),g()}),g()}function g(){const a=d.querySelector("#bdCast"),s=v[e.palette]||Object.values(v)[0],l=[e.seed,...Array.from({length:5},(t,o)=>e.base+o+1)].filter((t,o,c)=>c.indexOf(t)===o).slice(0,6);a.innerHTML="";const r=(t,o,c,m)=>{const i=document.createElement("button");i.type="button",i.className="wiChar",i.setAttribute("role","radio"),i.setAttribute("aria-label",t),i.setAttribute("aria-checked",String(o)),i.classList.toggle("on",o);const p=document.createElement("canvas");p.width=180,p.height=210;const f=p.getContext("2d");f.fillStyle=s.bg||"#F4EDE1",f.fillRect(0,0,p.width,p.height),c(f),i.append(p),i.onclick=m,a.append(i)};C.forEach((t,o)=>r(`มาสคอต${L[t]||t}`,e.char==="mascot"&&e.mascot.kind===t,c=>H(c,{kind:t,color:e.mascot.color,x:90,y:100,scale:.42,t:1+o*.4,mood:k[o%5]}),()=>{e.char="mascot",e.mascot.kind=t,n(),g()})),l.forEach((t,o)=>r(`ตัวการ์ตูนคนแบบที่ ${o+1}`,e.char==="person"&&Number(e.seed)===Number(t),c=>F(c,{x:90,y:82,scale:.42,t:1+o*.37,mood:k[o%5],look:J(t),tilt:0}),()=>{e.char="person",e.seed=t,n(),g()})),d.querySelector("#bdMascotColors").hidden=e.char!=="mascot",y()}function y(){if(!d)return;const a=(l,r)=>d.querySelectorAll(`[data-${l}]`).forEach(t=>{const o=String(t.dataset[l==="pal"?"pal":l])===String(r);t.classList.toggle("on",o),t.setAttribute("aria-checked",String(o))});a("pal",e.palette),a("bg",e.bg),a("card",e.card),a("mc",e.mascot.color);const s=e.char==="mascot"?L[e.mascot.kind]||e.mascot.kind:"คน";d.querySelector("#bdBrandSum").textContent=`${s} · ${_[e.palette]||e.palette} · ${R[e.bg]||e.bg} · ${j[e.card]||e.card}`,V()}let w=!1,x=null;function V(){w||(w=!0,setTimeout(async()=>{w=!1;try{await document.fonts.load("800 40px Kanit")}catch{}const a=d?.querySelector("#bdPreview");if(!a)return;const s=[{text:"ข้อแรก เครื่องร้อนจัด",start:0,end:2.5},{text:"เล่นเกมหนักๆ กลางแดด",start:2.6,end:5},{text:"ข้อที่ 2 ชาร์จใต้หมอน",start:5.1,end:8}],l={brand:I(),beats:[{line:0,kind:"item",title:"เครื่องร้อนจัด",art:"pair",left:{icon:"heat",label:"ร้อนจัด"},right:{icon:"battery",label:"แบตเสื่อม"},mood:"worry",tags:[{text:"เล่นเกมหนัก",say:"เล่นเกม"}],hl:["ร้อนจัด"]},{line:2,kind:"item",title:"ชาร์จใต้หมอน",icon:"charge",mood:"shock"}]},r=D(l,{duration:8,lines:s,face:{x:.5,y:.42,h:.3}});x||=Object.assign(document.createElement("canvas"),{width:1080,height:1920});try{G(x.getContext("2d"),1080,1920,4.2,r,null)}catch{}a.getContext("2d").drawImage(x,0,0,a.width,a.height)}))}const Q=()=>({id:"board",brand:I(),speed:h}),W=!0;function X(){return!0}async function Z(){throw new Error("ธีมนี้ใช้คลิปที่อัดเอง กรุณาเลือกคลิป")}export{I as brandFor,X as check,K as geminiPrompt,U as mount,W as needsVideo,Z as run,Q as videoJob};
