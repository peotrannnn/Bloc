import json,sys,importlib
import os;HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
D={}
for m in ['d1','d2','d3','d4','d5','d6','d7','d8']:
    try: mod=importlib.import_module(m)
    except ModuleNotFoundError: continue
    for k,v in vars(mod).items():
        if k.startswith('D') and isinstance(v,dict):
            for kk,vv in v.items(): D[kk]=list(vv)
bots=["Mr. Lấn Ép","Mr. Biết","Mr. Kiểm Soát","Mr. Nhây Nhưa","Bé khờ","Mr. Con Bạc","Mr. Thủ Môn","Mr. Bắt Chước","Mr. Lưu Manh","Cơ bản"]
out="'use strict';\n/* [I18N-DATA] Bảng dịch: khóa = chữ tiếng Việt gốc, giá trị = [en, de, ru, ja, zh] (có thể ngắn hơn: thiếu thì dùng English). Khóa có {} là mẫu.\n   SINH TỰ ĐỘNG từ tools/i18n-src (xem CLAUDE.md); sửa bảng thì sửa nguồn rồi chạy lại, hoặc sửa tay ở đây cũng được (file thuần dữ liệu). */\nconst I18N_DATA="+json.dumps(D,ensure_ascii=False,indent=0)+";\n/* Tên bot: tiếng Việt giữ nguyên, ngôn ngữ khác hiện bản không dấu (tự sinh) */\nconst I18N_BOTS="+json.dumps(bots,ensure_ascii=False)+";\n"
open(os.path.join(HERE,'..','..','js','i18n-data.js'),'w',encoding='utf8').write(out)
print(len(D),'entries')
