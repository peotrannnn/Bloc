'use strict';
/* [RUSH-UI] Phòng chờ + tin mạng của chế độ RUSH (Quoridor 2-3-4 người, chỉ online). Luật dùng js/rush-core.js (chung với server).
   Bàn cờ là 3D, dùng lại Stage/Walls/Camera của Classic: toàn bộ phần vẽ + chuột nằm ở js/view/rush3d.js (R3D); file này chỉ giữ trạng thái ván
   và chuyển tin cho R3D. Menu (menu.js) chuyển kết nối sang đây khi server báo welcome{mode:'rush'}.
     RushUI.open(conn,welcome)  vào phòng chờ (chọn màu + sẵn sàng; chủ phòng bấm "Vào chơi")
     RushUI.net(type,msg)       mọi tin server gửi sau đó (rlobby, rgame, rrejected, chat, close...)
   Quân cờ có MẶT: màu tối → mặt trắng, màu sáng → mặt đen (RushCore.PALETTE[i].dark). */
const RushUI=(()=>{
  const R=RushCore;
  const q=id=>document.getElementById(id);
  const WALL_WHY={none:'Bạn hết tường rồi.',overlap:'Chỗ này đã có tường.',cross:'Tường không được cắt ngang tường khác.',block:'Không được bịt kín hẳn đường tới đích của ai.',
    bad:'Vị trí tường không hợp lệ.',turn:'Chưa tới lượt bạn.',illegal:'Nước đi này không hợp lệ.',seq:'Bàn cờ vừa đổi, thử lại nha.',over:'Ván đã kết thúc.'};
  let conn=null,lobby=null,game=null,inGame=false,entering=false;

  const hexOf=i=>(R.PALETTE[i]||R.PALETTE[0]).hex,darkOf=i=>(R.PALETTE[i]||R.PALETTE[0]).dark;

  /* Ô màu vuông kiểu terminal có mặt ":)" (mặt trắng nếu màu tối, đen nếu màu sáng): dùng ở danh sách người và bảng chọn màu */
  const chip=(ci,cls)=>{const b=document.createElement('span');b.className='rksq'+(cls?' '+cls:'');b.style.background=hexOf(ci);b.style.color=darkOf(ci)?'#fff':'#111';b.textContent=':)';return b;};

  /* ================= PHÒNG CHỜ ================= */
  function open(c,w){
    conn=c;lobby=null;game=null;inGame=false;entering=false;
    q('rkCode').textContent=conn.code;
    q('rkMsg').textContent='Đang vô phòng…';
    q('rkSeats').textContent='';q('rkPal').textContent='';
    Menu.show('scRush');
    conn.autoReconnect(true);Online.setLastRoom(conn.code);
    conn.on('reconnecting',m=>{if(conn===c)net('reconnecting',m);});   /* menu.js không chuyển tin này (Classic tự đăng ký riêng) */
  }
  function paintLobby(){
    if(!lobby)return;
    const seats=lobby.seats,you=lobby.you,mine=seats[you];
    const box=q('rkSeats');box.textContent='';
    seats.forEach((s,i)=>{
      const row=document.createElement('div');row.className='rkrow'+(i===you?' me':'')+(s?'':' empty');
      const ic=document.createElement('span');ic.className='rkic';if(s&&s.color>=0)ic.appendChild(chip(s.color));row.appendChild(ic);
      const nm=document.createElement('span');nm.className='rkn';nm.textContent=s?s.name+(i===you?' (bạn)':''):'(trống)';row.appendChild(nm);
      const st=document.createElement('span');st.className='rks';
      if(s&&i!==lobby.host&&s.online){   /* sẵn sàng / chưa: một chấm (xanh = rồi, đỏ = chưa), cùng kiểu chấm số người online */
        const d=document.createElement('i');d.className='rkdot '+(s.ready?'ok':'no');d.dataset.tip=s.ready?'Sẵn sàng':'Chưa sẵn sàng';st.appendChild(d);
      }else st.textContent=!s?'':i===lobby.host?'* chủ phòng':'! mất kết nối';
      row.appendChild(st);box.appendChild(row);
    });
    /* bảng màu: ô đã có người lấy bị khóa */
    const pal=q('rkPal');pal.textContent='';
    const taken=new Set(seats.map((s,i)=>s&&i!==you&&s.color>=0?s.color:-1));
    for(const p of R.PALETTE){
      const b=document.createElement('button');b.type='button';b.className='rksw';b.style.background=p.hex;b.dataset.tn=p.name;
      b.setAttribute('aria-label',p.name);b.setAttribute('aria-pressed',mine&&mine.color===p.id);
      b.disabled=taken.has(p.id);
      b.style.color=p.dark?'#fff':'#111';b.textContent=':)';
      b.onclick=()=>conn.send({t:'color',i:p.id});
      pal.appendChild(b);
    }
    const n=seats.filter(Boolean).length,host=you===lobby.host;
    const others=seats.every((s,i)=>!s||i===lobby.host||s.ready);
    const rb=q('rkReady'),sb=q('rkStart');
    rb.hidden=host;rb.textContent=mine&&mine.ready?'Bỏ sẵn sàng':'Sẵn sàng';
    sb.hidden=!host;sb.disabled=!(n>=2&&others);
    q('rkMsg').textContent=host?(n<2?'Chờ thêm người… (cần ít nhất 2 người)':others?`Đủ ${n} người, bấm "Vô chơi" nha!`:'Chờ mọi người bấm sẵn sàng…'):(mine&&mine.ready?'Đã sẵn sàng, chờ chủ phòng bắt đầu…':'Chọn màu rồi bấm "Sẵn sàng".');
    q('rkInfo').textContent=n<=2?'2 người: hai cạnh đối diện · 10 tường':n===3?'3 người: trống 1 cạnh · 7 tường':'4 người: đủ 4 cạnh · 5 tường';
  }

  /* ================= VÁN ĐẤU (3D, js/view/rush3d.js) ================= */
  const apiFor=()=>({
    game:()=>game,
    send:m=>{if(m&&(m.t==='move'||m.t==='wall'))Perf.sent=performance.now();if(conn)conn.send(m);},   /* Perf.sent: đo độ trễ nước đi → lúc server trả rgame (hiện ở lớp phủ F) */
    why:c=>WALL_WHY[c]||'Không đặt được.',
    resign:()=>{if(conn)conn.send({t:'resign'});},
    again:()=>{if(conn)conn.send({t:'again'});},
    live:()=>!!conn&&!lost,
    exit:resigned=>{if(resigned){try{conn.send({t:'resign'});}catch(e){}}leave();}
  });
  let lost=false;
  /* Màn hình tải → dựng bàn 3D (three.js đã tải sẵn ở màn khởi động; chưa thì App.prepare làm nốt) */
  async function enterGame(){
    if(entering)return;entering=true;
    try{
      Loading.show('Chạy đua','Đang tải three.js…',6);await Loading.paint();
      await App.prepare((p,t)=>Loading.step(p,t));
      if(!game||!conn){entering=false;return;}
      await Loading.step(55,'Dựng bàn cờ 3D…');
      R3D.enter(apiFor());inGame=true;
      await Loading.step(75,'Xếp quân vô vị trí…');
      R3D.update(game);
      await Loading.step(90,'Làm nóng đồ họa…');
      R3D.prewarm();
      await Stage.prewarmPresent();
      await Loading.step(100,'Xong!');await Loading.hide(500);
    }catch(e){
      try{Loading.hide(0);}catch(_){}
      leave('Không tải được đồ họa 3D. Kiểm tra mạng rồi thử lại.');
    }
    entering=false;
  }
  function leaveToLobby(){
    inGame=false;R3D.exit();UI.el.menu.hidden=false;
    Menu.show('scRush');paintLobby();
  }
  function onGame(m){
    const st=m.st;R.rebuild(st);
    const first=!game;
    if(Perf.sent){Perf.rtt=performance.now()-Perf.sent;Perf.rttN=(Perf.rttN|0)+1;Perf.sent=0;}
    game={st,seatOf:m.seatOf,names:m.names,skins:m.skins||[],colors:m.colors,you:m.you,slot:m.slot,last:m.last,reason:m.reason,turnLeft:m.turnLeft};
    if(first||!inGame){if(!inGame&&!entering)enterGame();else if(inGame)R3D.update(game);}
    else R3D.update(game);
  }

  /* ================= TIN TỪ SERVER ================= */
  function net(t,m){
    if(t==='rlobby'){
      lobby=m;
      if(!inGame){if(!entering)paintLobby();}
      else if(game){
        R3D.presence(m);                                   /* ai rớt mạng / nối lại: thẻ trên dòng trạng thái */
        if(!m.started&&game.st.over)leaveToLobby();       /* ai đó bấm "Chơi lại": cả phòng về phòng chờ */
      }
      return;
    }
    if(t==='rgame'){lost=false;onGame(m);return;}
    if(t==='rrejected'){Perf.sent=0;if(inGame)R3D.rejected(WALL_WHY[m.reason]||'Bị từ chối.');return;}
    if(t==='chat'||t==='chatRejected'){if(inGame)Chat.recv(t,m);return;}
    if(t==='replaced'){leave('Phòng này vừa được mở ở tab khác.');return;}
    if(t==='error'){leave(m.reason==='version'?'Game vừa được cập nhật. Hãy tải lại trang (Ctrl+F5).':'Lỗi kết nối. Thử lại nha.');return;}
    if(t==='full'){leave('Phòng đã đủ người hoặc ván đã bắt đầu.');return;}
    if(t==='close'){leave(m.code===4002?'Phòng đã hết hạn.':'Mất kết nối với server.');return;}
    if(t==='reconnecting'){lost=true;if(inGame)R3D.say('Mất kết nối, đang nối lại…');}
  }
  /* Rời phòng (chủ động hoặc bị lỗi) rồi về màn Online */
  function leave(msg){
    const was=inGame;inGame=false;entering=false;game=null;lobby=null;
    try{R3D.exit();}catch(e){}
    try{Loading.hide(0);}catch(e){}
    UI.el.menu.hidden=false;
    Online.setLastRoom(null);
    Menu.leaveRoom();Menu.rush=false;conn=null;
    Menu.showOnline();if(msg)Menu.err(msg);
  }

  /* ================= GẮN SỰ KIỆN (một lần) ================= */
  function init(){
    q('rkReady').onclick=()=>{const me=lobby&&lobby.seats[lobby.you];if(conn&&me)conn.send({t:'ready',on:!me.ready});};
    q('rkStart').onclick=()=>{if(conn)conn.send({t:'start'});};
    q('rkCopy').onclick=()=>{const b=q('rkCopy');try{navigator.clipboard.writeText(conn.code).then(()=>{b.textContent='Đã chép';setTimeout(()=>{b.textContent='Chép mã';},1500);});}catch(e){}};
  }
  /* Rời từ phòng chờ (nút X / Esc) */
  function exitLobby(){leave();}
  document.addEventListener('DOMContentLoaded',init);
  return{open,net,exitLobby,get active(){return !!conn&&(inGame||!q('scRush').hidden);}};
})();
