# يا أسطى — Ya Osta

لعبة تاكسي مصرية 3D في المتصفح. المدينة خيالية ومتولّدة من بذرة (seed) واسمها **بحر النور**.

- Play: https://noorapp50-sudo.github.io/ya-osta/
- Engine: TypeScript + Vite + Three.js + Rapier (WASM)
- Docs: [GDD.md](GDD.md) · [TECH.md](TECH.md) · [ROADMAP.md](ROADMAP.md) · [ASSETS.md](ASSETS.md) · [CREDITS.md](CREDITS.md)

## التشغيل محليًا

```bash
npm install
npm run dev      # http://localhost:5173/ya-osta/
npm run build    # يبني في dist/
```

## التحكم

| المفتاح | الوظيفة |
| --- | --- |
| W / ↑ | بنزين |
| S / ↓ | فرامل |
| A D / ← → | دركسيون |
| Space | فرامل اليد |
| C | تغيير الكاميرا |
| R | رجوع لنقطة البداية |
| T | اختبار الفيزياء (0–100 وفرملة 80–0) |
| F3 | لوحة المطورين |
| H | إظهار/إخفاء الواجهة |

على الموبايل: العب في الوضع الأفقي، فيه أزرار دركسيون ودواسات على الشاشة.
