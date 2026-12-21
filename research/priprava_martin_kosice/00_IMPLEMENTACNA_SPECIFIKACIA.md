# Implementačná špecifikácia: Martin (`JLF UK`) a Košice (`UPJŠ LF`) + študijné podklady (`LFUK`)

Tento balík v `research/priprava_martin_kosice/` obsahuje všetky podklady, konfiguračné špecifikácie, štartovacie/testovacie JSON banky, vysvetlenia, errata, sylaby a nástroje potrebné na implementáciu škôl **JLF UK Martin** a **UPJŠ LF Košice** (a doplnenie študijných materiálov pre **LFUK Bratislava**), bez toho aby bolo zasiahnuté do produkčného kódu v `src/`.

---

## 1. Zmeny potrebné v kóde aplikácie (pri implementácii)

### 1.1 `src/types.ts` a `src/data/schools.ts`
- Dnes je `Subject = 'Biology' | 'Chemistry'`. Pre **JLF UK Martin** treba buď rozšíriť `Subject` o `'VSP'` (a pre každú školu filtrovať dostupné taby v `SubjectSelector.tsx`), alebo mať v `SchoolDefinition` pole `subjects: Subject[]` + `questionFormat`:
  - `lfuk`: `['Biology', 'Chemistry']`, formát `multi-select-8-to-4` (8 možností v banke, 4 v simulácii testu, 180 min)
  - `upjs`: `['Biology', 'Chemistry']`, formát `multi-select-8-to-4` (8 možností v banke, 4 v simulácii testu, **150 min**, max 800 b.)
  - `jlfuk`: `['Biology', 'Chemistry', 'VSP']`, formát `single-choice-4` (4 možnosti `a–d`, vždy práve 1 správna)
- V `src/App.tsx` nahradiť statické importy `OtazkyBio.json` / `OtazkyChem.json` mapou datasetov podľa `selectedSchoolId` (alebo dynamickým importom `() => import(...)`, aby sa zbytočne nezväčšoval úvodný bundle!).

### 1.2 Bodovací engine (`src/utils/testUtils.ts`)
- **UPJŠ LF Košice (`upjs`):** Používa rovnaký model ako LFUK — `100 Bio + 100 Chem`, max `800` bodov (`-4` až `+4` b. za otázku), čas **150 minút** (v `TestSetupView.tsx` len pridať preset podľa školy a znížiť čas zo 180 na 150 min).
- **JLF UK Martin (`jlfuk`):** Potrebuje novú bodovaciu vetvu pre SCIO `single-choice-4`:
  - Správna odpoveď: **`+1`** bod
  - Vynechaná / nezodpovedaná odpoveď: **`0`** bodov (bez tlačidla „žiadna odpoveď nie je správna“, vždy je presne 1 správna z 4)
  - Nesprávna odpoveď: **`-1/3`** bodu (`-0.3333...`)
  - Oddelené časovače pre sekcie: Biológia `40 ot. / 40 min`, Chémia `30 ot. / 40 min`, VŠP `66 ot. / 85 min` (`33` verbálnych `/ 35 min` + `33` analytických `/ 50 min` bez možnosti návratu medzi oddielmi).
  - Prepočet na prijímačkové body (váhový kalkulátor): `0.40 * percentil(Bio) + 0.40 * percentil(Chem) + 0.20 * percentil(VSP)` (max 100 b.) + bonifikácia do `8 b.` (`VP 21/2026`).

---

## 2. Prehľad pripravených súborov pre JLF UK Martin (`jlfuk_martin/`)

| Súbor | Obsah | Stav a použiteľnosť |
| :--- | :--- | :--- |
| [JLFUK_OtazkyBio.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/jlfuk_martin/JLFUK_OtazkyBio.json) | **40** originálnych otázok Biológie (`a–d`, 1 správna) | Priamo do appky (`Question[]` schéma). |
| [JLFUK_OtazkyChem.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/jlfuk_martin/JLFUK_OtazkyChem.json) | **30** originálnych otázok Chémie (`a–d`, 1 správna) | Priamo do appky; všetky výpočty overené Pythonom. |
| [JLFUK_OtazkyVSP.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/jlfuk_martin/JLFUK_OtazkyVSP.json) | **30** originálnych úloh VŠP (verbálne + analytické) | Priamo do appky (`subject: "VSP"`); analytika overená Pythonom. |
| [JLFUK_explanations.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/jlfuk_martin/JLFUK_explanations.json) | Vysvetlenia riešení ku všetkým 100 otázkam vyššie | Pre revízny / učebný mód po odpovedi. |
| [JLFUK_syllabus.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/jlfuk_martin/JLFUK_syllabus.json) | Tematické okruhy Bio, Chem, VŠP + odporúčaná literatúra | Pre tematické filtre a tréning agenta. |
| [scio_sk_2023_2024_official_samples.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/jlfuk_martin/scio_reference/scio_sk_2023_2024_official_samples.json) | Oficiálne školské mini-testy Scio s kľúčom (© Scio) | Referenčný/kalibračný vzor (nie na bezsúhlasovú distribúciu). |
| [scio_sk_2026_calibration_corpus.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/jlfuk_martin/scio_reference/scio_sk_2026_calibration_corpus.json) | Naparsované 2026 SK testy (`40+40` Bio, `30+30` Chem, `3×46` VŠP) + štatistiky úspešnosti | Kalibračný dataset pre tréning generatívneho agenta (© Scio). |

---

## 3. Prehľad pripravených súborov pre UPJŠ LF Košice (`upjs_kosice/`)

| Súbor | Obsah | Stav a použiteľnosť |
| :--- | :--- | :--- |
| [UPJS_OtazkyBio_starter.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/upjs_kosice/UPJS_OtazkyBio_starter.json) | **30** originálnych 8-možnostných otázok Biológie (`a–h`) | Štartovacia banka pre vývoj/testovanie UI Košíc (podľa UPJŠ sylabu a `UPJS_LF_2025` skripta). |
| [UPJS_OtazkyChem_starter.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/upjs_kosice/UPJS_OtazkyChem_starter.json) | **30** originálnych 8-možnostných otázok Chémie (`a–h`) | Štartovacia banka pre vývoj/testovanie UI Košíc (výpočty overené Pythonom). |
| [UPJS_explanations.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/upjs_kosice/UPJS_explanations.json) | Vysvetlenia ku všetkým 60 štartovacím otázkam | Pre revízny mód / študijný režim. |
| [UPJS_errata_2026.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/upjs_kosice/UPJS_errata_2026.json) | Oficiálne opravy Bio 2026 (ot. 359, 360) | Automaticky aplikovateľný patch pri importe knihy. |
| [UPJS_syllabus.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/upjs_kosice/UPJS_syllabus.json) | 13 Bio + 16 Chem okruhov z `Syllabus-Biology/Chemistry.pdf` | Tematické tagovanie a mapa učiva. |

**Jediný blok pre Košice:** Plná oficiálna zbierka 1500+1500 otázok UPJŠ sa predáva výlučne cez `unibook.upjs.sk` (a jej skeny sú za paywallom Scribdu: `781538731`, `781538762`). Keď budeš mať oficiálne PDF alebo OCR text tejto knihy, spusti pripravený importný skript [parse_upjs_book_template.py](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/tools/parse_upjs_book_template.py), ktorý ju skonvertuje do JSON formátu aplikácie a automaticky aplikuje [UPJS_errata_2026.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/upjs_kosice/UPJS_errata_2026.json).

---

## 4. Učebné materiály a nástroje (`ucebne_materialy_sk/` a `tools/`)
- [study_materials_index.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/ucebne_materialy_sk/study_materials_index.json): Kompletný JSON index všetkých otvorených/akademických PDF pre `lfuk`, `jlfuk` a `upjs` s licenciami, kapitolami a odporúčaným použitím.
- [LFUK_Bratislava_studijny_plan.json](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/ucebne_materialy_sk/LFUK_Bratislava_studijny_plan.json): Mapa študijných tém pre Bratislavu prepojená priamo na konkrétne bezplatné skriptá (`LFUK_*`, `Roubal_*`, `UPJS_*`, `SPU_SK_*`).
- [validate_banks.py](file:///home/matejsucak/WebstormProjects/testovac/research/priprava_martin_kosice/tools/validate_banks.py): Validátor všetkých JSON súborov proti schéme `src/types.ts`.
