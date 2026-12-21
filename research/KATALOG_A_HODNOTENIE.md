# Katalóg a hodnotenie stiahnutých zdrojov (Otázky, SCIO, Učebné materiály)

**Dátum inventúry:** 13. 12. 2026  
**Stav spracovania:** Iba stiahnuté a overené zdrojové súbory v priečinku `research/` (do databázy `src/data/*.json` zatiaľ nič nie je spracované).

---

## Metodika hodnotenia

Každý stiahnutý zdroj je hodnotený podľa 4 kritérií:

1. **Spoľahlivosť a oficiálnosť (`A` / `B` / `C`)**
   - **`A` (Oficiálny primárny zdroj):** Dokument priamo z webu fakulty, Scio alebo ŠPÚ MŠVVaŠ SR.
   - **`B` (Overený akademický / školský zdroj):** Skriptá alebo učebné texty autorov z univerzít (`UK`, `UPJŠ`, `MUNI`, `UPOL`, `ČVUT`) alebo gymnaziálnych pedagógov (napr. `J. Roubal`, `F. Zachoval`).
   - **`C` (Sekundárny / archívny / problematický zdroj):** Študentské poznámky tretích strán, staré `.doc` cvičenia alebo skeny komerčných kníh bez otvorenej licencie.
2. **Aktuálnosť (1–5★):** `5★` = platné pre prijímacie konanie 2026/2027–2027/2028 alebo aktuálne vydanie; `3–4★` = staršie vydania / nadčasová stredoškolská teória; `1–2★` = zastaraný formát alebo staršie ukážky.
3. **Technická spracovateľnosť:** `Digitálne PDF` (čistý text cez `pdftotext`), `Obrázkové / skenované PDF` (vyžaduje OCR), `JPG skeny` alebo `Word .doc`.
4. **Právna a praktická použiteľnosť pre aplikáciu:**
   - **Priamo do DB otázok:** Súbor má overené znenie + kľúč správnych odpovedí a je oficiálnou/otvorenou ukážkou alebo CC licenciou.
   - **Iba ako vzor / tréning generátora (AI):** Materiál nemá zverejnený kľúč alebo má prísnu doložku copyrightu (napr. testy Scio – použiť na učenie štruktúry, náročnosti a štýlu generátora originálnych úloh, nekopírovať doslovne).
   - **Nevhodné na distribúciu:** Komerčné skeny kníh (`Vacík`, `Mareček/Honza`, `Kosina/Šrámek`, `Pacák`) alebo materiály s obmedzením `iba na osobné účely` (`zones.sk`).

---

## 1. Prijímacie otázky a podmienky podľa škôl (`src/data/schools.ts`)

### 1.1 LFUK Bratislava (`lfuk`) — `01_lfuk_bratislava/`
*Poznámka: Otázky z Biológie a Chémie sú už v aplikácii spracované (`src/data/OtazkyBio.json`, `src/data/OtazkyChem.json`).*

| Súbor | Veľkosť / Rozsah | Kľúč / Obsah | Hodnotenie | Poznámka k použitiu |
| :--- | :--- | :--- | :--- | :--- |
| [VP_39_2026_Podmienky_prijatia_Slov.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/01_lfuk_bratislava/VP_39_2026_Podmienky_prijatia_Slov.pdf) | 305 KB / 14 s. | Oficiálne podmienky prijatia | `A`, 5★ | Presné počty otázok, váha SCIO VŠP a pravidlá pre prijímačky. |
| [Tabulka_pridelovania_bodov_SCIO.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/01_lfuk_bratislava/Tabulka_pridelovania_bodov_SCIO.pdf) | 74 KB / 3 s. | Prepočet percentilu VŠP/OSP na body | `A`, 5★ | Digitálne PDF; vhodné priamo pre kalkulátor šancí / simulátor prijímačiek. |

---

### 1.2 JLF UK Martin (`jlfuk`) — `02_jlfuk_martin/` + `08_scio/`
*Kľúčové zistenie: JLF UK Martin nepoužíva vlastnú tajnú/platenú testovnicu — prijímacie skúšky tvoria **100 % testy SCIO NPS/NSZ**: Biológia (40 %), Chémia (40 %) a VŠP/OSP (20 %).*

| Súbor | Veľkosť / Rozsah | Kľúč / Obsah | Hodnotenie | Poznámka k použitiu |
| :--- | :--- | :--- | :--- | :--- |
| [VP_2026_21_Podmienky_AR_27_28.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/02_jlfuk_martin/VP_2026_21_Podmienky_AR_27_28.pdf) | 297 KB / 17 s. | Oficiálne podmienky prijatia AR 2027/2028 | `A`, 5★ | Potvrdzuje požiadavky na prírodné vedy + VŠP a uznávané termíny. |
| [NSP_2027_SCIO_info.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/02_jlfuk_martin/NSP_2027_SCIO_info.pdf) | 81 KB / 1 s. | Špecifikácia váh NPS (Bio 40 % + Chem 40 % + VŠP 20 %) | `A`, 5★ | Autentické JLF UK testy sú stiahnuté v `08_scio/`. |

---

### 1.3 UPJŠ LF Košice (`upjs`) — `03_upjs_kosice/`
*Kľúčové zistenie: Kompletné modelové otázky (1500 Biológia + 1500 Chémia) UPJŠ **nezverejňuje zadarmo** — predáva ich výhradne cez svoj e-shop (`unibook.upjs.sk`). Zadarmo zverejňuje len oficiálne podmienky a Errata.*

| Súbor | Veľkosť / Rozsah | Kľúč / Obsah | Hodnotenie | Poznámka k použitiu |
| :--- | :--- | :--- | :--- | :--- |
| [Podmienky_prijatia_27_28_spojeny.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/03_upjs_kosice/Podmienky_prijatia_27_28_spojeny.pdf) | 620 KB / 7 s. | Oficiálne podmienky AR 2027/2028 | `A`, 5★ | Formát skúšky (100 Bio + 100 Chem, 8 možností a–h). |
| [ERRATA_BIO_2026.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/03_upjs_kosice/ERRATA_BIO_2026.pdf) | 170 KB / 1 s. | Oficiálne opravy modeloviek Biológia 2026 (ot. 359, 360) | `A`, 5★ | Dôležité pri verifikácii akýchkoľvek otázok UPJŠ z ročníka 2026. |

**Medzera a neoficiálne zdroje:**
- Na otvorenom webe (bez paywallu) **nie je dostupné** kompletné legálne ani neoficiálne PDF 1500+1500 testovnice UPJŠ (staré odkazy na Ulož.to už nie sú verejné; verejné testy na `testi.cz` z r. 2018 boli overené a **vyradené** pre neúplné/prázdne možnosti `a–h` a chyby).
- Kompletné oskenované PDF sa nachádzajú na **Scribde** (vyžaduje prihlásenie/predplatné — z princípu neobchádzané, len zalinkované na manuálne prevzatie):
  - **Biológia (vyd. 2022-2, 318 s.):** `https://www.scribd.com/document/781538731/Biologia-Subor-Otazok-Na-Prijimacie-Skusky-Na-LF-UPJS-Testovnice-Vyd-2022-2`
  - **Chémia (vyd. 2022, 327 s.):** `https://www.scribd.com/document/781538762/Chemia-Subor-Otazok-Na-Prijimacie-Skusky-Na-LF-UPJS-Testovnice-Vyd-2022` (plus skrátená verzia Biológia `913188935`, 42 s.)
- Na druhej strane UPJŠ zverejnila zadarmo vlastné lekárske a prírodovedecké učebnice v `09_ucebne_materialy/`.

---

### 1.4 LF MU Brno (`lfmu`) — `04_lfmu_brno/`
*Kľúčové zistenie: Kompletná kniha modelových otázok LF MU (Mornstein/Dostál/Slaninová, Munipress) je platená. Fakulta zadarmo zverejňuje oficiálne sylaby, doporučenú literatúru a **13 autentických ukážkových otázok** (bez priloženého kľúča).*

| Súbor | Veľkosť / Rozsah | Kľúč / Obsah | Hodnotenie | Poznámka k použitiu |
| :--- | :--- | :--- | :--- | :--- |
| [Podminky_prijimaciho_rizeni_2027_2028.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/04_lfmu_brno/Podminky_prijimaciho_rizeni_2027_2028.pdf) | 286 KB / 15 s. | Podmienky AR 2027/2028 | `A`, 5★ | Špecifický formát: 5 možností (`a–e`, v chémii/bio často *„žádná odpověď není správná“*), 1 správna, bez penalizácie. |
| [Biologie.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/04_lfmu_brno/Biologie.pdf) | 282 KB / 7 s. | Sylabus (8 okruhov) + literatúra + 3 ukážkové otázky (**bez kľúča**) | `A`, 5★ | Digitálne PDF; vzor štýlu a obtiažnosti LF MU, kľúč treba doplniť/overiť. |
| [Chemie.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/04_lfmu_brno/Chemie.pdf) | 465 KB / 7 s. | Sylabus (7 okruhov) + Vacík + 7 ukážkových otázok (**bez kľúča**) | `A`, 5★ | Obsahuje typické chytáky (napr. ot. 3 kyselina jablečná -> `e) žádná odpověď není správná`). |
| [Fyzika.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/04_lfmu_brno/Fyzika.pdf) | 408 KB / 6 s. | Sylabus (6 okruhov) + Svoboda + 3 ukážkové otázky (**bez kľúča**) | `A`, 5★ | Digitálne PDF; krátke výpočtové a pojmové úlohy. |
| [Brozura_2026.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/04_lfmu_brno/Brozura_2026.pdf) | 3.5 MB / 19 s. | Informačná brožúra pre uchádzačov 2027/2028 | `A`, 5★ | Termíny, prehľad programov a priebeh prijímačiek. |
| [Biology2022_A.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/04_lfmu_brno/en_2022_plne_testy/Biology2022_A.pdf) | 168 KB / 4 s. | **40 otázok** (ostrý test 2022, EN, bez kľúča) | `A`, 4★ | Kompletný reálny test LF MU (a–e vrátane `e) none of the answers is correct`); vhodné pre preklad/kalibráciu. |
| [Chemistry2022A.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/04_lfmu_brno/en_2022_plne_testy/Chemistry2022A.pdf) | 206 KB / 4 s. | **40 otázok** (ostrý test 2022, EN, bez kľúča) | `A`, 4★ | Kompletný reálny test LF MU v angličtine. |
| [Physics2022A.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/04_lfmu_brno/en_2022_plne_testy/Physics2022A.pdf) | 223 KB / 4 s. | **40 otázok** (ostrý test 2022, EN, bez kľúča) | `A`, 4★ | Kompletný reálny test LF MU v angličtine. |
| [LFMU_neofic_Chem_priklady_s_vysledky_scan_str54_79.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/04_lfmu_brno/neoficialne_a_kurzy/LFMU_neofic_Chem_priklady_s_vysledky_scan_str54_79.pdf) | 1.6 MB / 10 dvojstrán | **Neoficiálny sken modelovky LF MU Chémia** (str. 54–79, **s kľúčom**) | `C`, 3★ *(obsah `B`, právo sken)* | Všeobecná a organická chémia z knihy Mornstein/Sláma/Svoboda vrátane vytlačených kľúčov pod kapitolami; skenované na šírku (treba otočiť + OCR). |
| `neoficialne_a_kurzy/LFMU_kurz_01..13_*.pdf` (13 súborov) | 178–573 KB / 6–13 s. | Prednášky prípravného kurzu Chémie LF MU (RNDr. J. Tomandl) + Errata 2003 | `B`, 3★ | Digitálny text; v `01` sú opravy k 2. vyd. Mornsteinovej chémie. |

**Medzera a neoficiálne plné skeny:**
- Kompletné oskenované vydanie celej knihy (*Mornstein, Dostál, Slaninová*, 156 s.) je na **Scribde** (paywall/login — neobchádzané): `https://www.scribd.com/document/916110468/Modelove-Testove-Otazky-k-Prijimacim-Zkouskam-Na-LF-MU-fyzika-chemie-biologie-Vojtech-Mornstein-Jiri-Dostal-Iva-Slaninova-Z-Library` (a `877344967` / fyzika `738252549`).
- Zadarmo stiahnuté zdroje teraz pokrývajú 120 ostrých anglických otázok (2022), 13 českých ukážok (`med.muni.cz`) a 10 dvojstrán českého skenu chémie s kľúčom.

---

### 1.5 1. LF UK Praha (`lf1uk`) — `05_lf1uk_praha/`
*Kľúčové zistenie: Od roku 2025 1. LF UK **zrušila staré bifľovacie modelové knihy** a zaviedla nové single-choice testy zamerané na porozumenie. Na webe zadarmo zverejnila kompletné 50-otázkové vzorové testy **vrátane kľúča správnych odpovedí**.*

| Súbor | Veľkosť / Rozsah | Kľúč / Obsah | Hodnotenie | Poznámka k použitiu |
| :--- | :--- | :--- | :--- | :--- |
| [Podminky_2027_2028.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/05_lf1uk_praha/Podminky_2027_2028.pdf) | 503 KB / 67 s. | Oficiálne podmienky 2027/2028 | `A`, 5★ | Presné pravidlá: 1 správna zo 4, žiadne záporné body, bez kalkulačky v chémii/fyzike. |
| [Vzorovy_test_biologie.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/05_lf1uk_praha/Vzorovy_test_biologie.pdf) | 92 KB / 6 s. | **50 otázok + kompletný Klíč (1–50)** | `A`, 5★ | **Okamžite použiteľné** do appky (čistý digitálny text, single-choice A–D). |
| [Vzorovy_test_chemie.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/05_lf1uk_praha/Vzorovy_test_chemie.pdf) | 165 KB / 8 s. | **50 otázok + kompletný Klíč (1–50)** | `A`, 5★ | **Okamžite použiteľné** (pozor: niektoré otázky napr. 41–44 môžu obsahovať vzorce/obrázky — pri parsovaní skontrolovať). |
| [Vzorovy_test_fyziky.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/05_lf1uk_praha/Vzorovy_test_fyziky.pdf) | 108 KB / 7 s. | **50 otázok + kompletný Klíč (1–50)** | `A`, 5★ | **Okamžite použiteľné** (čistý digitálny text + kľúč). |
| [Vzorovy_test_biologie_bc.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/05_lf1uk_praha/Vzorovy_test_biologie_bc.pdf) | 95 KB / 8 s. | **70 otázok + kompletný Klíč (1–70)** | `A`, 5★ | Bakalárske študijné programy; výborný bonusový set na biológiu. |

---

### 1.6 LF UP Olomouc (`lfup`) — `06_lfup_olomouc/`
*Kľúčové zistenie: Kompletné modelové otázky (Kolářová, Dvořáčková, Chalupová) sú platená tlačená brožúra z Vydavatelství UP. Zadarmo sú oficiálne tematické okruhy, doporučená literatúra a informácie zo dňa otvorených dverí.*

| Súbor | Veľkosť / Rozsah | Kľúč / Obsah | Hodnotenie | Poznámka k použitiu |
| :--- | :--- | :--- | :--- | :--- |
| [Okruhy_otazek_k_PZ_01.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/06_lfup_olomouc/Okruhy_otazek_k_PZ_01.pdf) | 1.3 MB / 7 s. | Oficiálne sylaby Bio + Fyz + Chem a doporučená literatúra | `A`, 4★ | **POZOR: Skenované PDF (obrázky bez textovej vrstvy)!** Čitateľnosť vysoká, ale pred strojovym spracovaním treba spustiť OCR. Potvrdzuje formát „1 správna odpoveď“. |
| [Pripravne_seminare_2027.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/06_lfup_olomouc/Pripravne_seminare_2027.pdf) | 113 KB / 1 s. | Termíny prípravných seminárov 2027 a názov modeloviek | `A`, 5★ | Digitálne PDF; odkazuje na platené modelovky z VUP Olomouc. |
| [DOD_Vseobecne_lekarstvi.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/06_lfup_olomouc/DOD_Vseobecne_lekarstvi.pdf) | 1.3 MB / 23 s. | Prezentácia k prijímaciemu konaniu | `A`, 5★ | Potvrdzuje štruktúru (Bio, Chem, Fyz, 1 správna odpoveď, 1 alebo 0 bodov). |
| [BIOLOGY_sample_test.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/06_lfup_olomouc/en_sample_tests/BIOLOGY_sample_test.pdf) | 197 KB / 13 s. | **25 otázok + kompletný kľúč (`1C..25B`)** | `A`, 5★ | Oficiálny vzorový test LF UPOL (EN, digitálny text, ihneď použiteľný po preklade/úprave). |
| [CHEMISTRY_sample_test.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/06_lfup_olomouc/en_sample_tests/CHEMISTRY_sample_test.pdf) | 193 KB / 24 s. | **42 otázok + kompletný kľúč (`1C..42D`)** | `A`, 5★ | Oficiálny vzorový test LF UPOL (EN, digitálny text). |
| [PHYSICS_sample_test.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/06_lfup_olomouc/en_sample_tests/PHYSICS_sample_test.pdf) | 268 KB / 18 s. | **35 otázok + kompletný kľúč (`1D..35A`)** | `A`, 5★ | Oficiálny vzorový test LF UPOL (EN, digitálny text). |
| [Chemistry_sample_test.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/06_lfup_olomouc/en_sample_tests/Chemistry_sample_test.pdf), [Physics_sample_test.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/06_lfup_olomouc/en_sample_tests/Physics_sample_test.pdf) | 160 + 82 KB / 3 + 2 s. | Doplnkové cvičné testy LF UPOL (**s riešeniami**) | `A`, 4★ | Chem: 16 MC + 20 otvorených príkladov; Fyz: 15 MC + 10 úloh s výpočtami. |

**Medzera a neoficiálne zdroje:** Kompletná tlačená kniha od VUP Olomouc zadarmo na otvorenom webe nie je; čiastočné 20-stranové PDF skeny sú na **Scribde** (paywall): `https://www.scribd.com/document/749769458/Modelove-otazky-LF-UP-Olomouc` a `380592360`. Novonájdené anglické vzory z `lf.upol.cz` však poskytujú **102+ oficiálnych olomouckých otázok s kľúčmi**.

---

### 1.7 Bonusové české lekárske fakulty (`07_dalsie_fakulty_bonus/`)
*Hoci tieto 3 fakulty zatiaľ nie sú v `src/data/schools.ts`, obsahujú mimoriadne cenné oficiálne otázky **s kľúčom** (najmä 3. LF UK) a moderné ukážky (LFP Plzeň, 2. LF UK).*

| Súbor | Fakulta | Rozsah / Otázky | Kľúč | Hodnotenie | Poznámka k použitiu |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [3LFUK_Biologie_2025.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/3LFUK_Biologie_2025.pdf) | 3. LF UK | 4 s. / 30 otázok | **Áno (`*+1`/`*-0` inline)** | `A`, 5★ | **Okamžite strojovo spracovateľné**, ostrý test 2025. |
| [3LFUK_Chemie_2025.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/3LFUK_Chemie_2025.pdf) | 3. LF UK | 4 s. / 30 otázok | **Áno (`*+1`/`*-0` inline)** | `A`, 5★ | **Okamžite strojovo spracovateľné**, ostrý test 2025. |
| [3LFUK_Fyzika_2025.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/3LFUK_Fyzika_2025.pdf) | 3. LF UK | 5 s. / 30 otázok | **Áno (`*+1`/`*-0` inline)** | `A`, 5★ | **Okamžite strojovo spracovateľné**, ostrý test 2025. |
| [3LFUK_Tematicke_okruhy.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/3LFUK_Tematicke_okruhy.pdf) | 3. LF UK | 6 s. | Sylabus | `A`, 5★ | Oficiálne tematické okruhy k prijímačkám. |
| [LFP_Biologie_ukazka_2026.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/LFP_Biologie_ukazka_2026.pdf) | LF Plzeň | 4 s. / 25 ot. (č. 51–75) | Nie | `A`, 4★ | Čerstvé ukážky 2026 (vrátane priraďovacích tabuliek), bez kľúča. |
| [LFP_Chemie_ukazka_2026.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/LFP_Chemie_ukazka_2026.pdf) | LF Plzeň | 3 s. / 25 ot. (č. 26–50) | Nie | `A`, 3★ | Ot. 47–50 majú chemické štruktúry ako obrázky, bez kľúča. |
| [LFP_Fyzika_ukazka_2026.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/LFP_Fyzika_ukazka_2026.pdf) | LF Plzeň | 3 s. / 25 ot. (č. 1–25) | Nie | `A`, 4★ | Digitálny text 2026, bez kľúča. |
| [2LFUK_brozura_2027_28.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/2LFUK_brozura_2027_28.pdf) | 2. LF UK | 32 s. | Podmienky | `A`, 5★ | Popisuje testy + 30-otázkový Test všeobecných predpokladov. |
| [2LFUK_prijimacky_a_reseni_2017.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/2LFUK_prijimacky_a_reseni_2017.pdf) | 2. LF UK | 5 s. | Obsahuje text úloh (priestor/grafy) | `A`, 2★ | Starší súbor (2017), bez kompletného kľúča; skôr vizuálna inšpirácia. |
| [2LFUK_prijimacky_a_reseni_2018.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/2LFUK_prijimacky_a_reseni_2018.pdf) | 2. LF UK | 5 s. | Bez kľúča | `A`, 2★ | Logické úsudky a priestorové vzťahy (2018). |
| [2LFUK_vseob_predpoklady_2021.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/2LFUK_vseob_predpoklady_2021.pdf) | 2. LF UK | 3 s. | Bez kľúča | `A`, 3★ | Ukážka VŠP 2. LF UK (argumentácia + priestor/perspektíva). |
| [LFHK_UK_vzorovy_test.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/LFHK_UK_vzorovy_test.pdf) | LF UK HK | 5 s. / 65 ot. (Bio, Somatológia, Chem, Fyz) | Nie | `A`, 4★ | Kompletná ukážka prijímačiek do Hradca Králové v češtine. |
| [LFHK_UK_EN_vzorovy_test_s_odpovedmi.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/LFHK_UK_EN_vzorovy_test_s_odpovedmi.pdf) | LF UK HK | 17 s. / 70 ot. (Chem, Fyz, Mat) | Podľa PDF | `A`, 4★ | Anglická verzia vzorového testu LF HK. |
| [LF_OU_Ostrava_ukazka_modelovych_otazek.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/LF_OU_Ostrava_ukazka_modelovych_otazek.pdf) | LF OU | 4 s. | Bez kľúča | `A`, 4★ | Ukážky Bio, Chem, Fyz + VŠP zo všeobecného lekárstva v Ostrave. |
| [FaF_MU_Brno_modelove_otazky_s_riesenim.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/07_dalsie_fakulty_bonus/FaF_MU_Brno_modelove_otazky_s_riesenim.pdf) | FaF MU | 4 s. | **Áno (tučné zvýraznenie)** | `A`, 5★ | Bio, Chem, Fyz + logika s označenými správnymi odpoveďami (dobrý referenčný štýl MUNI). |

---

## 2. Materiály SCIO pre tréning generatívneho agenta (`08_scio/`)

**Strategické zhodnotenie:** Pre plánovaný tréning agenta (generovanie nekonečného prúdu nových úloh v štýle VŠP/OSP, Biológie a Chémie) predstavuje priečinok `08_scio/` veľmi kvalitný **referenčný korpus**:
- **Autentické ostré testy 2025–2026** poskytujú presnú taxonómiu úloh, dĺžku textov, štýl distraktorov, rozloženie obtiažnosti (vrátane reálnych štatistík čistej/korigovanej úspešnosti na titulných stranách!).
- **Dôležité upozornenie k ostrým 2025/2026 PDF (`T5`/`T6`/`T7`):** Scio na `download.scio.cz` zverejňuje celé zadania zadarmo, ale **kľúče správnych odpovedí ku konkrétnym termínom 2025/2026 verejne nesprístupňuje** (účastníci ich vidia iba vo svojom konte Scio) a v pätičke je výhradný copyright Scio. Preto:
  1. Ako **vzor štruktúry, pravidiel tvorby úloh a štýlu** (few-shot referencie, interné špecifikácie, typológia úloh) sú excelentné (`A`, `5★`).
  2. Ako **otázky s kľúčom** slúžia oficiálne mini-testy pre školy (`2023/2024` + [Riesenie_SK_2024_skoly.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/Riesenie_SK_2024_skoly.pdf)) a riešené analytické úlohy (`osp_testy_logika_023b/024b_reseni.doc`), plus si správnosť referenčných príkladov z 2026 treba pri príprave tréningových dát overiť odborným riešiteľom / verifikačným pipelineom.

### 2.1 Oficiálne SCIO VŠP / OSP testy (SK & CZ)

| Súbor | Rozsah / Úlohy | Štatistika na titulke / Kľúč | Hodnotenie | Využitie pre AI agenta |
| :--- | :--- | :--- | :--- | :--- |
| [VSP_SK_2026_05_T7.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/VSP_SK_2026_05_T7.pdf) | 20 s. / 66 úloh | Máj 2026, 819 rieš., čistá úsp. 39,2 % / bez kľúča | `A`, 5★ | Najaktuálnejší SK vzor oboch oddielov (33 verbálnych + 33 analytických). |
| [VSP_SK_2026_04_T6_A.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/VSP_SK_2026_04_T6_A.pdf) | 20 s. / 66 úloh | Apríl 2026, 1300 rieš., čistá úsp. 40,5 % / bez kľúča | `A`, 5★ | Varianta A (verbálne doplňovanie, analógie, kritické texty, grafy, zebry). |
| [VSP_SK_2026_04_T6_B.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/VSP_SK_2026_04_T6_B.pdf) | 20 s. / 66 úloh | Apríl 2026, 1277 rieš., čistá úsp. 41,4 % / bez kľúča | `A`, 5★ | Varianta B — ukážka paralelných rovnako náročných variantov testu. |
| [OSP_CZ_2025_05_T7_A.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/OSP_CZ_2025_05_T7_A.pdf) | 20 s. / 66 úloh | Květen 2025, 2049 rieš., čistá úsp. 51,2 % / bez kľúča | `A`, 5★ | Český OSP referenčný pár (A/B) pre pochopenie ekvivalencie CZ/SK verzií. |
| [OSP_CZ_2025_05_T7_B.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/OSP_CZ_2025_05_T7_B.pdf) | 20 s. / 66 úloh | Květen 2025, 2000 rieš., čistá úsp. 45,1 % / bez kľúča | `A`, 5★ | Varianta B k OSP 2025. |
| [VSP_SK_2023_skoly.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/VSP_SK_2023_skoly.pdf) | 5 s. / 15 úloh | Kľúč v `Riesenie_SK_2024_skoly.pdf` (1-B..15-A) | `A`, 4★ | Overený mini-set VŠP **s oficiálnym kľúčom**. |

### 2.2 Oficiálne SCIO testy z Biológie a Chémie (SK & CZ — zároveň JLF UK)

| Súbor | Rozsah / Úlohy | Štatistika / Kľúč | Hodnotenie | Využitie pre appku / agenta |
| :--- | :--- | :--- | :--- | :--- |
| [BIO_SK_2026_05_T7.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/BIO_SK_2026_05_T7.pdf) | 7 s. / 40 úloh | Máj 2026, 1042 rieš., čistá úsp. 53,5 % / bez kľúča | `A`, 5★ | Aktuálny ostrý test NPS Biológia (40 ot. / 40 min). |
| [BIO_SK_2026_04_T6.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/BIO_SK_2026_04_T6.pdf) | 7 s. / 40 úloh | Apríl 2026, 1366 rieš., čistá úsp. 49,4 % / bez kľúča | `A`, 5★ | Ostrý test NPS Biológia (apríl 2026). |
| [BIO_CZ_2026_05_T7.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/BIO_CZ_2026_05_T7.pdf) | 7 s. / 40 úloh | Květen 2026, 1042 rieš., čistá úsp. 53,5 % / bez kľúča | `A`, 5★ | Český paralelný test k SK T7 (užitočné na CZ/SK slovnú zásobu). |
| [BIO_CZ_2026_04_T5.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/BIO_CZ_2026_04_T5.pdf) | 7 s. / 40 úloh | Březen 2026, 1351 rieš., čistá úsp. 48,6 % / bez kľúča | `A`, 5★ | Ďalší unikátny 40-otázkový set z marca 2026. |
| [BIO_SK_2024_skoly.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/BIO_SK_2024_skoly.pdf) | 3 s. / 8 úloh | **Kľúč v `Riesenie_SK_2024_skoly.pdf`** (`1.C..8.D`) | `A`, 4★ | Overený mini-set s oficiálnym kľúčom. |
| [CHE_SK_2026_05_T7.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/CHE_SK_2026_05_T7.pdf) | 8 s. / 30 úloh | Máj 2026, 650 rieš., čistá úsp. 53,7 % / bez kľúča | `A`, 5★ | Aktuálny ostrý test NPS Chémia (30 ot. / 40 min, kalkulačka povolená). |
| [CHE_SK_2026_04_T6.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/CHE_SK_2026_04_T6.pdf) | 8 s. / 30 úloh | Apríl 2026, 820 rieš., čistá úsp. 60,7 % / bez kľúča | `A`, 5★ | Ostrý test NPS Chémia (apríl 2026). |
| [CHE_CZ_2026_05_T7.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/CHE_CZ_2026_05_T7.pdf) | 8 s. / 30 úloh | Květen 2026, 650 rieš., čistá úsp. 53,7 % / bez kľúča | `A`, 5★ | Český ekvivalent Máj 2026 T7. |
| [CHE_CZ_2026_04_T6.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/CHE_CZ_2026_04_T6.pdf) | 8 s. / 30 úloh | Duben 2026, 820 rieš., čistá úsp. 60,7 % / bez kľúča | `A`, 5★ | Český ekvivalent Apríl 2026 T6. |
| [CHE_SK_2024_skoly.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/CHE_SK_2024_skoly.pdf) | 4 s. / 8 úloh | **Kľúč v `Riesenie_SK_2024_skoly.pdf`** (`1.D..8.A`) | `A`, 4★ | Overený mini-set s oficiálnym kľúčom (pozn.: mierne nižšia kvalita OCR vrstvy na s. 3–4). |
| [Riesenie_SK_2024_skoly.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/Riesenie_SK_2024_skoly.pdf) | 2 s. | Oficiálne kľúče + percentile chart (VŠP, MAT, AJ, Bio, Che) | `A`, 5★ | Referenčný kľúč k školským ukážkovým testom. |

### 2.3 Metodiky tvorby úloh, špecifikácie tém a cvičné `.doc` súbory

| Súbor | Obsah | Hodnotenie | Využitie pre agenta |
| :--- | :--- | :--- | :--- |
| [scio_cz_jak_pripravujeme_testy.txt](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/scio_cz_jak_pripravujeme_testy.txt) | Oficiálny metodický článok Scio (role: autor, garant, oponent, pilotant; diskriminácia a obtiažnosť úloh; 5 -> 4 možnosti) | `A`, 5★ | **Základný systémový prompt / pravidlá kvality** pre generátor a oponenta (critic agent). |
| [scio_sk_VSP_popis.txt](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/scio_sk_VSP_popis.txt), [scio_cz_OSP_popis.txt](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/scio_cz_OSP_popis.txt) | Štruktúra VŠP/OSP, časovanie, bodovanie (+1 / 0 / −⅓), povolené pomôcky | `A`, 5★ | Špecifikácia obmedzení a formátu testu. |
| [scio_sk_Biologia_popis.txt](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/scio_sk_Biologia_popis.txt), [scio_cz_Biologie_popis.txt](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/scio_cz_Biologie_popis.txt) | Presný rozpis tém + zoznam odporúčaných SŠ učebníc | `A`, 5★ | Tématické obmedzenia pre generátor Bio úloh. |
| [scio_sk_Chemia_popis.txt](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/scio_sk_Chemia_popis.txt), [scio_cz_Chemie_popis.txt](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/scio_cz_Chemia_popis.txt) | Presný rozpis tém anorganiky/organiky/biochémie + literatúra | `A`, 5★ | Tématické obmedzenia pre generátor Chem úloh. |
| [scio_sk_popis_a_ukazky_nps.txt](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/scio_sk_popis_a_ukazky_nps.txt), [scio_cz_popis_a_ukazky_nsz.txt](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/scio_cz_popis_a_ukazky_nsz.txt), [FAQ_prijimacky_Scio.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/FAQ_prijimacky_Scio.pdf) | Oficiálny prehľad skúšok NPS/NSZ | `A`, 5★ | Vysvetlenie fungovania testov a percentilu. |
| [oscio_OSP_pruvodce_2026.txt](file:///home/matejsucak/WebstormProjects/testovac/research/08_scio/oscio_OSP_pruvodce_2026.txt) | Sprievodca OSP 2027 (vrátane riešených príkladov krok-za-krokom: verbálne, analytické, stratégie) | `B`, 4★ | Výborné okomentované vzory riešení (Chain-of-Thought príklady), hoci z nezávislého portálu. |
| `osp_testy_*.doc` (7 súborov: `005a`, `017a`, `023a`/`b`, `024a`/`b`, `se_slovy_07`) | Staršie Word 2003 cvičenia z `osp-testy.cz` (`logika 023b` a `024b` majú detailné krok-za-krokom vysvetlenia!) | `C`, 3★ | Dobré ako šablóna postupu riešenia *zebier*, kvantitatívneho porovnávania a slovných analógií; technicky treba konvertovať cez LibreOffice. |

---

## 3. Učebné materiály a štátne kurikulá (`09_ucebne_materialy/`)

### 3.1 Štátne vzdelávacie štandardy (`09_ucebne_materialy/curricula/`)

| Súbor | Rozsah | Hodnotenie | Význam |
| :--- | :--- | :--- | :--- |
| [SPU_SK_Biologia_cielove_poziadavky_2019.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/curricula/SPU_SK_Biologia_cielove_poziadavky_2019.pdf) | 10 s. | `A`, 5★ | Oficiálny zoznam gymnaziálneho maturitného učiva SR (platné od 1. 9. 2019), základ pre Scio Bio aj LFUK. |
| [SPU_SK_Chemia_cielove_poziadavky_2019.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/curricula/SPU_SK_Chemia_cielove_poziadavky_2019.pdf) | 25 s. | `A`, 5★ | Kompletný štandard učiva chémie SŠ vrátane očakávaných výpočtov. |
| [SPU_SK_Ekologia_cielove_poziadavky_2019.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/curricula/SPU_SK_Ekologia_cielove_poziadavky_2019.pdf) | 6 s. | `A`, 5★ | Pokrýva ekologickú časť Scio Biológie. |
| [SPU_SK_Fyzika_cielove_poziadavky_2019.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/curricula/SPU_SK_Fyzika_cielove_poziadavky_2019.pdf) | 25 s. | `A`, 5★ | Štandard učiva fyziky pre slovenské gymnáziá (relevantné pre LF MU, 1./3. LF UK, LF UPOL). |

### 3.2 Biológia (`09_ucebne_materialy/biologia/` — 16 súborov)

| Súbor | Rozsah | Licencia | Hodnotenie | Pokrytie a využitie |
| :--- | :--- | :--- | :--- | :--- |
| [LFUK_Repetitorium_a_modelove_otazky_1.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/LFUK_Repetitorium_a_modelove_otazky_1.pdf) | 207 s. | **CC BY-SA 4.0** | `A`, 5★ | **Špičkový zdroj (2026, LFUK)!** Teória + **855** modelových S/N otázok s kľúčom (pregraduálna lekárska biológia a genetika — výborne pokrýva bunku a molekulárnu genetiku, presahuje však miestami rozsah SŠ). |
| [LFUK_Repetitorium_a_otazky_2.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/LFUK_Repetitorium_a_otazky_2.pdf) | 184 s. | **CC BY-SA 4.0** | `A`, 5★ | **Špičkový zdroj (2026, LFUK)!** Pokračovanie + **870** modelových otázok s kľúčom (genetika, delenie buniek, imunita, evolúcia). |
| [LFUK_Nove_trendy_lekarska_biologia_genetika.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/LFUK_Nove_trendy_lekarska_biologia_genetika.pdf) | 234 s. | **CC BY-NC-SA 4.0** | `A`, 5★ | Vysokoškolská učebnica LFUK (2024) — moderná molekulárna biológia a genetika (na nekomerčné štúdium/RAG). |
| [LFUK_Lekarska_biologia_a_genetika_1.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/LFUK_Lekarska_biologia_a_genetika_1.pdf), [_2.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/LFUK_Lekarska_biologia_a_genetika_2.pdf) | 104 + 137 s. | Všetky práva vyhradené (UK) | `A`, 4★ | Oficiálne bezplatné e-knihy LFUK (`fmed.uniba.sk`), hĺbkový kontext pre najťažšie genetické a cytologické otázky LFUK. |
| [UPJS_LF_2025_Lekarska_biologia_a_genetika_skriptum.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/UPJS_LF_2025_Lekarska_biologia_a_genetika_skriptum.pdf) | 168 s. | Všetky práva vyhradené (UPJŠ) | `A`, 5★ | Čerstvé 2025 skriptum UPJŠ LF (pre Bc. programy — úrovňou veľmi blízke prímačkám na UPJŠ LF!). |
| [UPJS_LF_2025_Metody_genetika_molekulova_biologia.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/UPJS_LF_2025_Metody_genetika_molekulova_biologia.pdf) | 237 s. | **CC BY-NC-ND 4.0** | `A`, 4★ | Hĺbkové metódy molekulárnej biológie a ľudskej genetiky (2025). |
| [UPJS_LF_2025_Prakticke_cvicenia_lek_biologia.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/UPJS_LF_2025_Prakticke_cvicenia_lek_biologia.pdf) | 181 s. | **CC BY-NC-ND 4.0** | `A`, 4★ | Praktiká z cytológie, mikroskopie a genetiky (2025). |
| [UPJS_PF_2023_Anatomicke_terminy_cloveka.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/UPJS_PF_2023_Anatomicke_terminy_cloveka.pdf) | 117 s. | **CC BY 4.0** | `B`, 5★ | **Najvoľnejšia licencia (CC BY 4.0)!** Výborný prehľad anatomického názvoslovia človeka. |
| [UPJS_PF_2022_Systematika_cievnatych_rastlin.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/UPJS_PF_2022_Systematika_cievnatych_rastlin.pdf), [UPJS_PF_2025_Biologia_kryptogamov.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/UPJS_PF_2025_Biologia_kryptogamov.pdf) | 221 + 64 s. | **CC BY-NC-ND 4.0** | `B`, 4★ | Pokrývajú botaniku vyšších aj nižších rastlín (užitočné pre Scio Biológia a LF MU). |
| [MUNI_PrF_Botanika.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/MUNI_PrF_Botanika.pdf) | 141 s. | Bez explicitnej CC (verejný text PřF MUNI) | `B`, 4★ | Prehľadný úvod do botaniky (Tichý, MUNI) v češtine. |
| [CUNI_PrF_Morfologie_obratlovcu.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/CUNI_PrF_Morfologie_obratlovcu.pdf) | 56 s. | Bez explicitnej CC (verejná prednáška PřF UK) | `B`, 4★ | Porovnávacia morfológia živočíchov / stavovcov (Černý, Němec — relevantné pre LF UPOL/LF MU fylogenézu sústav). |
| [UPOL_PrF_Bunecna_biologie.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/UPOL_PrF_Bunecna_biologie.pdf) | 116 s. | Bez explicitnej CC (materiál PřF UPOL) | `B`, 4★ | Vybrané kapitoly z bunkovej biológie v češtine (Dvořák, Cvek). |
| [ZmaturujSK_poznamky_biologia_2_rocnik.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/ZmaturujSK_poznamky_biologia_2_rocnik.pdf), [_3_rocnik.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/ZmaturujSK_poznamky_biologia_3_rocnik.pdf) | 53 + 56 s. | `zones.sk` — **iba osobné účely** | `C`, 3★ | Gymnaziálne osnovy (2. roč. morfológia/fyziológia živočíchov a rastlín, 3. roč. biológia človeka a genetika); nepublikovať verejne v appke bez súhlasu. |

**Zistená medzera v Biológii:** Máme výborné bezplatné texty pre bunkovú biológiu, genetiku, botaniku a anatómiu človeka, ale chýba samostatná otvorená SŠ učebnica *Fyziológie človeka a systematiky živočíchov* pod CC licenciou (túto úlohu zatiaľ suplujú poznámky zo `zones.sk` a [CUNI_PrF_Morfologie_obratlovcu.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/biologia/CUNI_PrF_Morfologie_obratlovcu.pdf)).

### 3.3 Chémia (`09_ucebne_materialy/chemia/` — 25 súborov)

| Skupina / Súbory | Rozsah | Technická kvalita / Licencia | Hodnotenie | Poznámka |
| :--- | :--- | :--- | :--- | :--- |
| **J. Roubal (6 dielov):** [Nazvoslovi_vypocty.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Roubal_Nazvoslovi_vypocty.pdf), [Obecna_chemie.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Roubal_Obecna_chemie.pdf), [Anorganicka_chemie.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Roubal_Anorganicka_chemie.pdf), [Organicka_chemie.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Roubal_Organicka_chemie.pdf), [Biochemie.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Roubal_Biochemie.pdf), [Analyticka_chemie.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Roubal_Analyticka_chemie.pdf) | 369 s. spolu (36 + 59 + 70 + 84 + 88 + 32 s.) | **Digitálny text**, Gymnázium Duchcov | **`B`, 5★** | **Najlepší stredoškolský základ chémie!** Pokrýva komplet gymnaziálnu chémiu od výpočtov a názvoslovia po biochémiu. |
| **UPJŠ PF (4 diely, 2022–2025):** [Zaklady_organickej_chemie.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/UPJS_PF_2024_Zaklady_organickej_chemie.pdf), [Ulohy_vypocty_biochemia_metabolizmus.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/UPJS_PF_2024_Ulohy_vypocty_biochemia_metabolizmus.pdf), [Struktura_a_reaktivita_ulohy.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/UPJS_PF_2022_Struktura_a_reaktivita_ulohy.pdf), [Laboratorna_technika_a_vypocty.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/UPJS_PF_2025_Laboratorna_technika_a_vypocty.pdf) | 88 + 54 + 114 + 95 s. | **Digitálny text, CC BY-NC-ND 4.0** | **`B`, 5★** | Aktuálne slovenské vysokoškolské učebnice s množstvom príkladov na výpočty, organiku a metabolizmus (výborne dopĺňa biochemickú časť LF MU / 1. LF UK / UPJŠ). |
| [UPJS_LF_Lekarska_chemia.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/UPJS_LF_Lekarska_chemia.pdf) | 169 s. | Digitálny text (2012, ISBN) | `B`, 3★ | Návody na praktické cvičenia UPJŠ LF (skôr laboratórne postupy než prijímačková teória). |
| [MUDrTest_Vypocty_v_chemii_vzorce_priklady.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/MUDrTest_Vypocty_v_chemii_vzorce_priklady.pdf) | 15 s. | Digitálny text (voľný PDF dokument MUDrTest) | `B`, 4★ | Prehľad výpočtových vzorcov a riešených príkladov v chémii pre medikov v slovenčine. |
| [Maturitni_temata_1.zip](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Maturitni_temata_1.zip), [Maturitni_temata_2.zip](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Maturitni_temata_2.zip) | 27 `.doc` + 1 `.doc` | Digitálny text (`.doc`) | `C`, 3–4★ | Štruktúrované maturitné témy (často prevzaté poznámky), dobre čitateľné cez LibreOffice. |
| [ZmaturujSK_poznamky_chemia_2_rocnik.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/ZmaturujSK_poznamky_chemia_2_rocnik.pdf), [_3_rocnik.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/ZmaturujSK_poznamky_chemia_3_rocnik.pdf) | 27 + 44 s. | Digitálny text / `zones.sk` (iba osobné účely) | `C`, 3★ | Stručné slovenské maturitné zhrnutie. |
| **F. Zachoval (5 súborov):** [Zachoval_Prehled_Obecna.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Zachoval_Prehled_Obecna.pdf), [_Anorganika.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Zachoval_Prehled_Anorganika.pdf), [_Organika.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Zachoval_Prehled_Organika.pdf), [_Biochemie.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Zachoval_Prehled_Biochemie.pdf), [_Komplexy.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Zachoval_Prehled_Komplexy.pdf) | 192 s. spolu | **Skenované / rastrové PDF** (bez textovej vrstvy) | `B–C`, 3★ | Obsahovo dobré gymnaziálne prehľady, ale pre stroje nečitateľné bez OCR; preferovať **Roubala**. |
| **Skeny komerčných kníh (POZOR na copyright!):** [Prehled_stredoskolske_chemie.zip](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Prehled_stredoskolske_chemie.zip) *(Vacík, SPN 1995)*, [Chemie_Sbirka_prikladu.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Chemie_Sbirka_prikladu.pdf) *(Mareček & Honza)*, [Chemie_Vypocty_a_reakce.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Chemie_Vypocty_a_reakce.pdf) *(Kosina & Šrámek, ALBRA)*, [Jak_porozumet_organicke_chemii.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/chemia/Jak_porozumet_organicke_chemii.pdf) *(Pacák, Karolinum)* | 182 JPG + 75 + 91 + 163 s. | **Skeny / JPG bez OCR**, komerčný copyright | `C`, 2–4★ *(obsah 5★, právo 1★)* | Hoci ide o najznámejšie kanonické učebnice (Vacík je priamo v odporúčanej literatúre LF MU), sú to neoficiálne skeny vydavateľských kníh -> **nepoužívať na verejnú distribúciu ani priame citovanie v appke**, nanajvýš na osobné overenie obsahu / po získaní licencie. |

### 3.4 Fyzika (`09_ucebne_materialy/fyzika/` — 8 + 9 súborov)

| Súbor | Rozsah | Technická kvalita / Licencia | Hodnotenie | Poznámka |
| :--- | :--- | :--- | :--- | :--- |
| [UPJS_PF_2023_Kmity_vlny_optika.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/fyzika/UPJS_PF_2023_Kmity_vlny_optika.pdf) | 144 s. | **Digitálny text, CC BY-NC-ND 4.0** | `B`, 5★ | Aktuálny (2023) slovenský text (J. Füzer), pokrýva kmitanie, vlnenie a optiku. |
| **Aldebaran / FEL ČVUT (P. Kulhánek):** [Aldebaran_Fyzika_1_Kulhanek.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/fyzika/Aldebaran_Fyzika_1_Kulhanek.pdf), [Aldebaran_Fyzika_1_sbirka.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/fyzika/Aldebaran_Fyzika_1_sbirka.pdf), [Aldebaran_Elektromagneticke_pole.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/fyzika/Aldebaran_Elektromagneticke_pole.pdf), [Aldebaran_Kvantovka.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/fyzika/Aldebaran_Kvantovka.pdf) | 143 + 55 + 119 + 98 s. | **Digitálny text** (verejné skriptá FEL ČVUT / AGA, 2020–2024) | `B`, 4★ | Extrémne presné teoretické texty; pre prijímačky na medicínu je však *Fyzika 1* (+ zbierka) z pohľadu mechaniky/termodynamiky najpoužiteľnejšia, zatiaľ čo *Elektromagnetické pole* a *Kvantovka* idú do vysokoškolskej matematiky (Maxwellove rovnice). |
| [ZmaturujSK_poznamky_fyzika.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/fyzika/ZmaturujSK_poznamky_fyzika.pdf), [_2_rocnik.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/fyzika/ZmaturujSK_poznamky_fyzika_2_rocnik.pdf), [_3_rocnik.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/09_ucebne_materialy/fyzika/ZmaturujSK_poznamky_fyzika_3_rocnik.pdf) + `zmaturuj_temy/` (9 PDF) | 25 + 31 + 34 s. + 9 tém (3–7 s.) | Digitálny text / `zones.sk` (iba osobné účely) | `C`, 3–4★ | Pokrývajú presne stredoškolský rozsah (mechanika, elektrina, obvody, jadro), obmedzenie `zones.sk`. |

---

## 4. Súhrn použiteľnosti a ďalšie odporúčania

1. **Pripravené na okamžité spracovanie (overené otázky + oficiálny kľúč):**
   - **1. LF UK Praha:** 150 otázok pre lekárstvo (50 Bio + 50 Chem + 50 Fyz) + 70 Bc. Bio v `05_lf1uk_praha/` *(plus archívne modelovky z r. 2011 na verejnom Google Drive `1HD-9ThLaBTSwNbljoM9JgW5vheqhdBiI`, od r. 2025 však už neplatné)*.
   - **LF UP Olomouc:** 102+ oficiálnych otázok s kľúčom (25 Bio + 42 Chem + 35 Fyz + cvičné sady v EN) v `06_lfup_olomouc/en_sample_tests/`.
   - **3. LF UK Praha (bonus):** 90 otázok z r. 2025 (30 Bio + 30 Chem + 30 Fyz) v `07_dalsie_fakulty_bonus/`.
   - **LFUK repetitóriá (CC BY-SA 4.0):** 855 + 870 modelových S/N otázok z lekárskej biológie a genetiky (vhodné po vytriedení otázok, ktoré zodpovedajú SŠ úrovni).
   - **SCIO mini-testy (školy 2023/2024):** 15 VŠP + 8 Bio + 8 Chem s oficiálnym kľúčom.
2. **Pre JLF UK Martin a SCIO agenta:**
   - **5 ostrých VŠP/OSP testov** (každý 66 úloh) + **8 ostrých Bio/Chem testov** (40 resp. 30 úloh) + kompletné metodiky tvorby úloh Scio = výborný dataset pre návrh promptov, few-shot šablón a štýlovú kalibráciu generatívneho agenta. Pred pridaním konkrétnych otázok do ostrej databázy JLF UK treba dopočítať/overiť správne odpovede k testom z r. 2025–2026 (oficiálny verejný kľúč chýba).
3. **Školy s platenými oficiálnymi testovnicami (`UPJŠ LF`, `LF MU`, `LF UPOL`):**
   - **LF MU Brno** a **LF UPOL** majú po novom v `research/` aj **reálne kompletné testy / skeny s výsledkami** (`Biology2022_A`/`Chemistry2022A`/`Physics2022A` = 120 úloh; olomoucké EN vzory s kľúčom = 102+ úloh; český sken z Mornsteina s kľúčmi v `LFMU_neofic_Chem_priklady_s_vysledky_scan_str54_79.pdf`).
   - Kompletné oskenované PDF pôvodných tlačených kníh pre **UPJŠ LF (318 + 327 s.)** a **LF MU (156 s.)** existujú verejne indexované výlučne na **Scribde** (paywall/login — odkazy sú uvedené vyššie pri jednotlivých fakultách).
   - **Vyradený zdroj:** Verejné užívateľské testy UPJŠ na `testi.cz` (r. 2018) sa po kontrole ukázali ako nekompletné (chýbajú texty možností `a–h`) a neboli stiahnuté.
4. **Odporúčané technické prečistenie pred budúcim spracovaním:**
   - Komerčné skeny v `09_ucebne_materialy/chemia/` (`Vacík`, `Mareček/Honza`, `Kosina/Šrámek`, `Pacák`) ponechať len ako internú rešerš / alebo vyradiť, ak aplikácia bude komerčne distribuovaná.
   - Pre [Okruhy_otazek_k_PZ_01.pdf](file:///home/matejsucak/WebstormProjects/testovac/research/06_lfup_olomouc/Okruhy_otazek_k_PZ_01.pdf) (LF UPOL) pred prípadným textovým spracovaním spustiť OCR.
