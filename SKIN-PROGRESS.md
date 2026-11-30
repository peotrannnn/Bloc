# TIẾN TRÌNH: chọn skin quân cờ (nối PawnSkins vào game)

Yêu cầu: skin chỉ cho ONLINE (Classic/Rush/Hỗn Loạn) và đấu AI; online thì 2 bên thấy skin nhau; màn chọn skin hiện lúc vô game; 6 ngôn ngữ;
tên 1 từ (EN: Christmas, Yeehaw, Conical, Beach, Skirt, Drip, Kid, Ghutra, Bikini, COP!, Pizza);
mở khóa = thắng bot thì nhận skin của bot đó (Bé Khờ không tặng); bikini / police / pizza do Mr. Biết tặng.

## ĐÃ XONG (code + test không-trình-duyệt đều đạt)
- [x] js/pskin.js — kho skin, mở khóa, lưu localStorage
- [x] màn chọn skin #scSkin (index.html, css/pskin.css, js/pskin-ui.js, Menu: nút Skin) + toast mở khóa
- [x] gắn skin vào Classic / Hỗn Loạn / đấu máy (app.js skinsFor, Pawns.setSkin, Pawns.update)
- [x] mạng: hello{skin} → server/src/skins.js → oppSkin (welcome/started/state); Rush: skins[] trong rgame
- [x] Rush: rush.js + rush3d.js (makePawn, frame, exit)
- [x] mở khóa khi thắng bot (App.skinWin → PSkin.beat)
- [x] i18n 6 ngôn ngữ (tools/i18n-src/d7.py, đã build lại js/i18n-data.js)
- [x] test: tools/pskin-test.js, server/test/skins.mjs; test cũ vẫn đạt; CLAUDE.md đã ghi

## CHƯA LÀM / CẦN BẠN KIỂM
- [ ] Chạy thử trên trình duyệt thật (môi trường mình không có mạng/Chromium): màn chọn skin, skin hiện đúng 2 bên online, Rush, đèn cảnh sát
- [ ] Chạy lại tools/i18n-test.py, chat-ui-test.py, perf-ui-test.py (cần Chromium)
- [ ] Xem trước 3D trong màn chọn (hiện chỉ emoji)
- [ ] Bot đối thủ chưa có skin; replay chưa có skin
- [x] Mở khóa kiểu mỗi bot tặng skin (xem CLAUDE.md): 8 bot thường 1 skin/bot, Mr. Biết 3 skin, Bé khờ không tặng
