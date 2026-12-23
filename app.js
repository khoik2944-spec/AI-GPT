(() => {
"use strict";
const $ = (id) => document.getElementById(id);
const els = {
 screen:$("screen"),lock:$("lockscreen"),home:$("homescreen"),app:$("appView"),appBody:$("appBody"),
 cc:$("controlCenter"),shutdown:$("shutdown"),poweroff:$("poweroff"),toast:$("toast"),island:$("island")
};
let state = {locked:true,powered:true,currentApp:null,cc:false,brightness:100,volume:55,sound:true,action:0,settings:{wifi:true,bluetooth:true,airplane:false,focus:false},notes:"",calc:"0",phoneNumber:"",toastTimer:null,islandTimer:null};
const appNames={settings:"Cài đặt",messages:"Tin nhắn",photos:"Ảnh",camera:"Camera",phone:"Điện thoại",safari:"Safari",music:"Nhạc",notes:"Ghi chú",clock:"Đồng hồ",calculator:"Máy tính",weather:"Thời tiết",appstore:"App Store",calendar:"Lịch"};
const icons={wifi:"⌁",bluetooth:"ᛒ",airplane:"✈",focus:"☾"};
function toast(message){els.toast.textContent=message;els.toast.classList.remove("hidden");clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>els.toast.classList.add("hidden"),1900)}
function beep(freq=640,duration=.045){if(!state.sound)return;try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=new C(),o=c.createOscillator(),g=c.createGain();o.frequency.value=freq;o.type="sine";g.gain.setValueAtTime(.035,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+duration);o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+duration);o.onended=()=>c.close()}catch(e){}}
function showOnly(which){["lock","home","app","cc","shutdown","poweroff"].forEach(k=>els[k].classList.toggle("hidden",k!==which))}
function updateClock(){const d=new Date(),time=d.toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit",hour12:false}),date=d.toLocaleDateString("vi-VN",{weekday:"long",day:"numeric",month:"long"});$("statusTime").textContent=time;$("lockClock").textContent=time;$("homeClock").textContent=time;$("lockDate").textContent=date.charAt(0).toUpperCase()+date.slice(1);$("ccDate").textContent=$("lockDate").textContent;$("homeDay").textContent=d.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"}).toUpperCase()}
function unlock(){if(!state.powered)return;if(!state.locked)return;state.locked=false;showOnly("home");beep(540)}
function lock(){state.locked=true;state.currentApp=null;state.cc=false;showOnly("lock")}
function openApp(name){if(!state.powered||state.locked)return;state.currentApp=name;state.cc=false;$("appTitle").textContent=appNames[name]||name;renderApp(name);showOnly("app");beep(520)}
function closeApp(){state.currentApp=null;showOnly("home");beep(430)}
function toggleCC(){if(!state.powered||state.locked)return;state.cc=!state.cc;showOnly(state.cc?"cc":(state.currentApp?"app":"home"));beep(500)}
function expandIsland(){if(!state.powered)return;els.island.classList.add("expanded");els.island.querySelector(".island-dot").style.display="block";clearTimeout(state.islandTimer);state.islandTimer=setTimeout(()=>els.island.classList.remove("expanded"),2600);toast("Dynamic Island · Đang hoạt động")}
function actionPress(){state.action=(state.action+1)%4;const modes=["Im lặng","Tập trung","Đèn pin","Máy ảnh"];toast("Action: "+modes[state.action]);beep(740);if(state.action===2)toast("Đèn pin đã bật");if(state.action===3)openApp("camera")}
function volume(delta){state.volume=Math.max(0,Math.min(100,state.volume+delta));$("volume").value=state.volume;toast("Âm lượng: "+state.volume+"%");beep(360+state.volume*4)}
function powerMenu(){if(!state.powered)return;els.shutdown.classList.remove("hidden");showOnly("shutdown");$("powerSlider").value=0;beep(300)}
function turnOff(){state.powered=false;state.locked=true;state.currentApp=null;state.cc=false;showOnly("poweroff");beep(180,.18)}
function turnOn(){state.powered=true;state.locked=true;showOnly("lock");beep(520,.12);toast("Đang khởi động iPhone")}
function renderApp(name){
 const b=els.appBody;
 if(name==="settings"){b.innerHTML='<h2>Cài đặt</h2><div class="settings-group">'+setting("wifi","Wi-Fi","Đã kết nối","⌁")+setting("bluetooth","Bluetooth","Đang bật","ᛒ")+setting("airplane","Chế độ máy bay","", "✈")+setting("focus","Tập trung","", "☾")+'</div><div class="settings-group">'+row("Chung","⚙")+row("Màn hình & Độ sáng","☼")+row("Âm thanh & Cảm ứng","♫")+row("Thông báo","▤")+row("Pin","▰")+'</div><p>iOS 27 Concept · Phiên bản mô phỏng 1.0</p>';return}
 if(name==="messages"){b.innerHTML='<h2>Tin nhắn</h2><div class="message-list"><div class="message-item"><b>Khôi</b><span>Chào! Đây là bản mô phỏng iOS.</span></div><div class="message-item"><b>Apple</b><span>Chào mừng bạn đến với iPhone.</span></div></div><div id="chatMessages"><div class="bubble">Xin chào! 👋</div></div><div class="chat-input"><input id="messageText" placeholder="Tin nhắn iMessage"><button id="sendMessage">Gửi</button></div>';return}
 if(name==="photos"){b.innerHTML='<h2>Thư viện</h2><p>Gần đây · 6 mục</p><div class="photo-grid">'+Array.from({length:9},(_,i)=>'<div class="photo-tile" style="filter:hue-rotate('+(i*28)+'deg)"></div>').join("")+'</div><p>Ảnh minh họa trong bản mô phỏng.</p>';return}
 if(name==="camera"){b.innerHTML='<h2>Camera</h2><div style="height:230px;border-radius:18px;background:linear-gradient(145deg,#25384b,#10151d 55%,#3a4551);display:grid;place-items:center;color:#bfc9d8;font-size:48px">◉</div><p style="text-align:center">Ảnh · Video · Chân dung</p><button class="primary-button" id="shutter" style="display:block;margin:18px auto">● Chụp ảnh</button>';return}
 if(name==="phone"){b.innerHTML='<h2>Điện thoại</h2><div class="phone-number" id="phoneNumber">'+(state.phoneNumber||"")+'</div><div class="phone-keypad">'+["1","2","3","4","5","6","7","8","9","*","0","#"].map(n=>'<button data-digit="'+n+'">'+n+'</button>').join("")+'</div><button class="primary-button" id="callButton" style="display:block;margin:auto;background:#35c759">Gọi</button>';return}
 if(name==="safari"){b.innerHTML='<h2>Safari</h2><form id="browserForm" style="display:flex;gap:6px"><input class="browser-bar" id="browserInput" placeholder="Tìm kiếm hoặc nhập địa chỉ"><button class="primary-button">Đi</button></form><div style="margin-top:30px;text-align:center"><div style="font-size:48px;color:#1684f8">◉</div><b>Yêu thích</b><p>Trình duyệt minh họa. Liên kết bên ngoài sẽ mở trong tab mới.</p><button class="primary-button" id="openExample">Mở example.com</button></div>';return}
 if(name==="music"){b.innerHTML='<h2>Đang phát</h2><div class="music-card">♫</div><h3 style="text-align:center">Spatial Dreams</h3><p style="text-align:center">iOS Concept Soundtrack</p><div class="music-controls"><button id="musicPrev">◀</button><button id="musicPlay">▶</button><button id="musicNext">▶</button></div>';return}
 if(name==="notes"){b.innerHTML='<h2>Ghi chú</h2><textarea class="note-input" id="noteText" rows="12" style="width:100%;border-radius:12px;resize:vertical">'+escapeHTML(state.notes)+'</textarea><p>Tự động lưu trên thiết bị này.</p>';return}
 if(name==="calculator"){b.innerHTML='<h2>Máy tính</h2><div class="calc"><div class="calc-display" id="calcDisplay">0</div>'+["AC","±","%","÷","7","8","9","×","4","5","6","−","1","2","3","+","0",".","⌫","="].map((v,i)=>'<button class="'+(i<3?"fn":([3,7,11,15,19].includes(i)?"op":""))+'" data-calc="'+v+'" style="'+(v==="0"?"grid-column:span 2;aspect-ratio:auto;border-radius:40px":"")+'">'+v+'</button>').join("")+'</div>';return}
 if(name==="weather"){b.innerHTML='<div class="weather-screen"><p>ĐÔNG ANH</p><div class="sun">☀️</div><div class="temp">24°</div><p>Trời quang</p><p>Cao 27° · Thấp 19°</p></div>';return}
 if(name==="clock"){b.innerHTML='<h2>Đồng hồ</h2><div class="weather-screen"><div class="temp" id="clockLive">09:41</div><p>Giờ địa phương</p><button class="primary-button" id="startTimer">Bắt đầu hẹn giờ 1 phút</button><p id="timerResult"></p></div>';return}
 if(name==="appstore"){b.innerHTML='<h2>Khám phá</h2><div class="settings-group">'+row("Ứng dụng nổi bật","✦")+row("Trò chơi","🎮")+row("Cập nhật","↻")+'</div><p>App Store chỉ là giao diện mô phỏng, không tải ứng dụng thật.</p>';return}
 if(name==="calendar"){b.innerHTML='<h2>Tháng 12</h2><div class="settings-group"><div class="setting-row"><b>23</b>　Hôm nay</div><div class="setting-row">Không có sự kiện sắp tới</div></div>';return}
 b.innerHTML="<h2>"+(appNames[name]||"Ứng dụng")+"</h2><p>Ứng dụng mô phỏng.</p>";
}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function setting(key,label,sub,symbol){return '<button class="setting-row '+(state.settings[key]?"active":"")+'" data-setting="'+key+'"><span class="setting-symbol">'+symbol+'</span><span>'+label+(sub?'<small style="display:block;color:#888;font-size:8px;margin-top:3px">'+sub+'</small>':'')+'</span><i class="switch"></i></button>'}
function row(label,symbol){return '<button class="setting-row" data-row="'+label+'"><span class="setting-symbol">'+symbol+'</span><span>'+label+'</span><span class="chevron">›</span></button>'}
function refreshToggles(){document.querySelectorAll("[data-toggle]").forEach(el=>el.classList.toggle("active",!!state.settings[el.dataset.toggle]));document.querySelectorAll("[data-setting]").forEach(el=>el.classList.toggle("active",!!state.settings[el.dataset.setting]))}
function handleClick(e){
 const app=e.target.closest("[data-app]");if(app){openApp(app.dataset.app);return}
 const toggle=e.target.closest("[data-toggle]");if(toggle){const k=toggle.dataset.toggle;state.settings[k]=!state.settings[k];if(k==="airplane"&&state.settings.airplane){state.settings.wifi=false;state.settings.bluetooth=false}refreshToggles();beep(580);return}
 const settingBtn=e.target.closest("[data-setting]");if(settingBtn){const k=settingBtn.dataset.setting;state.settings[k]=!state.settings[k];if(k==="airplane"&&state.settings.airplane){state.settings.wifi=false;state.settings.bluetooth=false}renderApp("settings");beep(580);return}
 const ccBtn=e.target.closest("[data-cc]");if(ccBtn){toast(ccBtn.dataset.cc==="camera"?"Camera nhanh":"Đã bật "+ccBtn.dataset.cc);return}
 const digit=e.target.closest("[data-digit]");if(digit){state.phoneNumber+=digit.dataset.digit;$("phoneNumber").textContent=state.phoneNumber;beep(500);return}
 const calc=e.target.closest("[data-calc]");if(calc){calcPress(calc.dataset.calc);return}
 const rowBtn=e.target.closest("[data-row]");if(rowBtn){toast(rowBtn.dataset.row+" · Cài đặt mô phỏng");return}
}
function calcPress(v){let d=$("calcDisplay");if(!d)return;let x=d.textContent;if(v==="AC"){d.textContent="0";return}if(v==="⌫"){d.textContent=x.length>1?x.slice(0,-1):"0";return}if(v==="="){try{let expr=x.replace(/×/g,"*").replace(/÷/g,"/").replace(/−/g,"-");if(!/^[0-9+*/.() -]+$/.test(expr))throw 0;let n=Function('"use strict";return ('+expr+')')();d.textContent=Number.isFinite(n)?String(Number(n.toFixed(8))):"Lỗi"}catch(e){d.textContent="Lỗi"}return}if(v==="±"){d.textContent=x.startsWith("-")?x.slice(1):"-"+x;return}if(v==="%"){d.textContent=String(Number(x)/100);return}if(["÷","×","−","+"].includes(v)){d.textContent=x.replace(/[+÷×−]$/,"")+v;return}d.textContent=x==="0"&&v!=="."?v:x+v}
document.addEventListener("click",handleClick);
$("appBack").addEventListener("click",closeApp);
$("appMore").addEventListener("click",()=>toast("Tùy chọn ứng dụng"));
$("island").addEventListener("click",expandIsland);
$("physicalAction").addEventListener("click",actionPress);
$("physicalVolUp").addEventListener("click",()=>volume(5));
$("physicalVolDown").addEventListener("click",()=>volume(-5));
$("physicalPower").addEventListener("click",powerMenu);
let powerHold=null;
$("physicalPower").addEventListener("pointerdown",()=>{powerHold=setTimeout(powerMenu,550)});
["pointerup","pointerleave","pointercancel"].forEach(ev=>$("physicalPower").addEventListener(ev,()=>clearTimeout(powerHold)));
$("powerSlider").addEventListener("input",e=>{if(Number(e.target.value)>94)turnOff()});
$("cancelShutdown").addEventListener("click",()=>{showOnly(state.locked?"lock":"home");beep(500)});
$("emergency").addEventListener("click",()=>toast("SOS · Chế độ mô phỏng"));
$("powerOn").addEventListener("pointerdown",()=>{state.onHold=setTimeout(turnOn,700)});
["pointerup","pointerleave","pointercancel"].forEach(ev=>$("powerOn").addEventListener(ev,()=>clearTimeout(state.onHold)));
$("powerOn").addEventListener("click",()=>{if(!state.powered)turnOn()});
$("resetPhone").addEventListener("click",()=>{state.powered=true;state.locked=true;state.currentApp=null;showOnly("lock");toast("Đã khởi động lại mô phỏng")});
$("soundToggle").addEventListener("click",()=>{state.sound=!state.sound;$("soundToggle").textContent=state.sound?"♫":"♪";toast(state.sound?"Âm thanh bật":"Âm thanh tắt")});
$("flashlight").addEventListener("click",()=>toast("Đèn pin đã bật"));
$("lockCamera").addEventListener("click",()=>{unlock();openApp("camera")});
$("unlockHandle").addEventListener("click",unlock);
$("brightness").addEventListener("input",e=>{state.brightness=Number(e.target.value);els.screen.style.filter="brightness("+(state.brightness/100)+")"});
$("volume").addEventListener("input",e=>{state.volume=Number(e.target.value)});
document.addEventListener("click",e=>{
 if(e.target.id==="sendMessage"){const input=$("messageText"),v=input.value.trim();if(v){$("chatMessages").insertAdjacentHTML("beforeend",'<div class="bubble out">'+escapeHTML(v)+'</div>');input.value=""}}
 if(e.target.id==="shutter")toast("Đã chụp ảnh · Ảnh minh họa");
 if(e.target.id==="callButton"){toast(state.phoneNumber?"Đang gọi "+state.phoneNumber:"Nhập số điện thoại trước");state.phoneNumber=""}
 if(e.target.id==="openExample")window.open("https://example.com","_blank","noopener");
 if(e.target.id==="musicPlay")e.target.textContent=e.target.textContent==="▶"?"Ⅱ":"▶";
 if(e.target.id==="startTimer"){let end=Date.now()+60000;const out=$("timerResult");out.textContent="01:00";const t=setInterval(()=>{let n=Math.max(0,Math.ceil((end-Date.now())/1000));out.textContent="00:"+String(n).padStart(2,"0");if(!n){clearInterval(t);toast("Hẹn giờ kết thúc")}},250)}
});
document.addEventListener("input",e=>{if(e.target.id==="noteText")state.notes=e.target.value});
$("browserForm").addEventListener?.("submit",()=>{});
document.addEventListener("submit",e=>{if(e.target.id==="browserForm"){e.preventDefault();let v=$("browserInput").value.trim();if(v){let url=/^https?:\/\//i.test(v)?v:"https://www.google.com/search?q="+encodeURIComponent(v);window.open(url,"_blank","noopener")}}});
// One gesture engine for touch, pen and mouse. Ignore app content so normal scrolling still works.
let gestureStart=null;
els.screen.addEventListener("pointerdown",e=>{
 if(!state.powered||e.button!==0)return;
 const target=e.target;
 if(target.closest("button,input,textarea,.app-body"))return;
 const rect=els.screen.getBoundingClientRect();
 gestureStart={x:e.clientX,y:e.clientY,time:Date.now(),height:rect.height,width:rect.width};
},{passive:true});
window.addEventListener("pointerup",e=>{
 if(!gestureStart||!state.powered)return;
 const g=gestureStart;gestureStart=null;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(Date.now()-g.time>1100||Math.max(Math.abs(dx),Math.abs(dy))<32)return;
 if(Math.abs(dy)<Math.abs(dx)*1.15)return;
 const fromTop=g.y<Math.max(90,g.height*.12);
 const fromBottom=g.y>g.height-Math.max(100,g.height*.14);
 if(dy<0){
  if(state.cc){toggleCC();return}
  if(state.locked){unlock();return}
  if(state.currentApp&&fromBottom){closeApp();return}
  if(!state.currentApp&&fromBottom){toast("Đang ở Màn hình chính");return}
 }else{
  if(state.cc){toggleCC();return}
  if(!state.locked&&fromTop){toggleCC();return}
  if(!state.locked&&!state.currentApp){toast("Tìm kiếm");return}
 }
},{passive:true});
window.addEventListener("pointercancel",()=>{gestureStart=null},{passive:true});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(state.cc)toggleCC();else if(state.currentApp)closeApp();else if(!state.locked)lock()}});
refreshToggles();updateClock();setInterval(updateClock,1000);
})();