# 鏈上資金追蹤案例庫

把區塊鏈上一筆錢怎麼流動,整理成零基礎也看得懂的案例頁:結論、資金流向圖、時間軸、事實與推論分開。

- 網站:GitHub Pages(見 repo 右側 About)
- 規則:[`AGENTS.md`](AGENTS.md)(`CLAUDE.md` 匯入同一份)

## 新增一個案例

```bash
cp templates/case.json cases/<slug>.json     # 填內容
# 在 cases/index.json 最前面加一筆
python tools/check_cases.py                  # 必須顯示 OK
python -m http.server 8000                   # 打開 http://localhost:8000/case.html?c=<slug>
```

不用寫任何 HTML:案例頁、流向圖、時間軸都由 `assets/app.js` 讀 JSON 自動產生。

## 結構

| 路徑 | 內容 |
| --- | --- |
| `index.html` | 首頁與案例清單 |
| `case.html` | 案例頁模板 |
| `guide.html` | 追蹤方法與名詞 |
| `cases/` | 每個案例一個 JSON |
| `templates/case.json` | 新案例模板 |
| `tools/check_cases.py` | 格式檢查 |

資料只來自公開區塊鏈與公開瀏覽器;推論都有標註,不涉及任何人的真實身分,也不是投資建議。
