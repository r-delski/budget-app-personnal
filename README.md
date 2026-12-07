# Budget Ko

Simpleng budget app para sa sahod bawat cutoff (15th at katapusan), 13th month, at plano sa pagbayad ng utang.

- Gumagana sa phone at computer, at puwedeng i-install bilang app (PWA).
- **Nasa device mo lang ang data** (localStorage). Walang server at walang account.
- Gumagana kahit offline pagkatapos ng unang bukas.

## Paano gamitin

1. **Settings**: ilagay ang sahod bawat cutoff at ang buwanang gastos.
2. **Utang**: idagdag ang bawat utang (hulog, ilang hulog pa, due date, cutoff na pagbabayaran).
3. **13th**: ilagay ang 13th month at ang budget nito.
4. **Buod / Cutoff**: i-check ang utang kapag nabayaran na.
5. **Settings → I-export**: mag-backup paminsan-minsan. Gamitin ang **Import** para ibalik.

## I-install sa phone

- **Android (Chrome):** buksan ang link → ⋮ → *Install app* o *Add to Home screen*.
- **iPhone (Safari):** buksan ang link → Share → *Add to Home Screen*.

## Patakbuhin sa computer

```powershell
py -m http.server 8765
```

Tapos buksan ang http://127.0.0.1:8765/

## Kapag may update

Palitan ang `VERSION` sa `sw.js` (hal. `budget-ko-v2`) para makuha ng phone ang bagong bersyon.
