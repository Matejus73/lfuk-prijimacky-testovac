#!/usr/bin/env python3
"""Generate and mathematically/logically verify starter question banks for JLF UK Martin."""

import json
import math
from pathlib import Path

OUT_DIR = Path(__file__).resolve().parents[1] / "jlfuk_martin"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def q_item(subject: str, qid: str, topic: str, question: str, opts: list[str], correct_idx: int, explanation: str):
    assert len(opts) == 4, f"{qid}: must have 4 options"
    assert 0 <= correct_idx < 4, f"{qid}: invalid correct_idx"
    assert len(set(opts)) == 4, f"{qid}: duplicate options"
    labels = ["a", "b", "c", "d"]
    return (
        {
            "id": qid,
            "subject": subject,
            "question": question,
            "options": [
                {"label": labels[i], "text": opts[i], "is_correct": i == correct_idx}
                for i in range(4)
            ],
        },
        {
            "id": qid,
            "subject": subject,
            "topic": topic,
            "correct_label": labels[correct_idx],
            "explanation": explanation,
        },
    )


def verify_science_and_vsp_math():
    # Biology #29 Chargaff: C=22% => G=22%, A=(100-44)/2 = 28%
    assert (100 - 2 * 22) / 2 == 28
    # Biology #31 AaBb x AaBb => aabb = 1/16 = 6.25%
    assert math.isclose(1 / 16 * 100, 6.25)
    # Biology #34 Hardy-Weinberg: q^2 = 0.09 => q = 0.3, p = 0.7, 2pq = 0.42
    q = math.sqrt(0.09)
    p = 1 - q
    assert math.isclose(2 * p * q, 0.42)

    # Chemistry #1: n=3 max electrons = 2*3^2 = 18
    assert 2 * (3 ** 2) == 18
    # Chemistry #6: 4.48 dm3 CO2 -> mol = 0.2 -> CaCO3 (M=100) = 20 g
    assert math.isclose((4.48 / 22.4) * 100.0, 20.0)
    # Chemistry #7: 200 g 30% -> solute = 60 g; 60 / 0.12 = 500 g -> add 300 g water
    assert math.isclose(200 * 0.30 / 0.12 - 200, 300.0)
    # Chemistry #8: 11.7 g NaCl (M=58.5) in 0.25 dm3 -> c = 0.2/0.25 = 0.8 mol/dm3
    assert math.isclose((11.7 / 58.5) / 0.25, 0.8)
    # Chemistry #9: 0.005 M Ba(OH)2 -> [OH-]=0.01 -> pOH=2 -> pH=12
    assert math.isclose(14 + math.log10(2 * 0.005), 12.0)

    # VSP #16: ratio 3:4:5, sum = 360 -> largest = 5/12 * 360 = 150
    assert (5 / (3 + 4 + 5)) * 360 == 150
    # VSP #17: A makes 12/h, B makes 18/h => together 30/h => 150 parts in 5 hours
    assert 150 / (12 + 18) == 5
    # VSP #18: 20% discount then 20% markup -> 0.8 * 1.2 = 0.96 -> 4% cheaper
    assert math.isclose(0.8 * 1.2, 0.96)
    # VSP #19: avg speed = 2*60*90/(60+90) = 72 km/h
    assert (2 * 60 * 90) / (60 + 90) == 72
    # VSP #20: 40 students, 25 English, 18 German, 5 neither -> both = 25+18-(40-5) = 8
    assert 25 + 18 - (40 - 5) == 8
    # VSP #21: 60% of 150 passed -> 90; of those 2/3 girls -> 60 girls passed; total failed = 60
    assert int(150 * 0.60 * (2 / 3)) == 60
    # VSP #22: a # b = (a + b) * |a - b| => (5 # 2) # 3 = (7*3) # 3 = 21 # 3 = 24 * 18 = 432
    op = lambda a, b: (a + b) * abs(a - b)
    assert op(op(5, 2), 3) == 432
    # VSP #23: x > 1 => (x+1)/x = 1 + 1/x vs x/(x+1) < 1 -> left always greater
    for x in [1.1, 2, 10, 100]:
        assert (x + 1) / x > x / (x + 1)
    # VSP #24: n integer, n^2 vs 2n -> n=0 => 0=0; n=3 => 9>6; n=1 => 1<2 -> cannot determine
    assert (0 ** 2 == 2 * 0) and (3 ** 2 > 2 * 3) and (1 ** 2 < 2 * 1)
    # VSP #25: 15% of 240 = 36; 12% of 300 = 36 -> equal
    assert math.isclose(0.15 * 240, 0.12 * 300)
    # VSP #26: 0 < x < 1 => x^3 < x^2
    for x in [0.1, 0.5, 0.9]:
        assert x ** 3 < x ** 2
    # VSP #29: zebra check (4 doctors: Jana, Marek, Peter, Zuzana; specialties: kardiológia, chirurgia, neurológia, pediatria; floors: 1,2,3,4)
    import itertools
    sols = []
    specs = ["kardiológia", "chirurgia", "neurológia", "pediatria"]
    floors = [1, 2, 3, 4]
    for sp in itertools.permutations(specs):
        for fl in itertools.permutations(floors):
            s = dict(zip(["Jana", "Marek", "Peter", "Zuzana"], sp))
            f = dict(zip(["Jana", "Marek", "Peter", "Zuzana"], fl))
            if s["Marek"] == "kardiológia" or s["Marek"] == "pediatria":
                continue
            if f["Peter"] != 4:
                continue
            # Neurologist is on floor 2
            neu_person = [p for p, val in s.items() if val == "neurológia"][0]
            if f[neu_person] != 2:
                continue
            # Jana is 1 floor above cardiologist
            kar_person = [p for p, val in s.items() if val == "kardiológia"][0]
            if f["Jana"] != f[kar_person] + 1:
                continue
            # Surgeon is NOT on floor 4 and Zuzana is not pediatrician
            sur_person = [p for p, val in s.items() if val == "chirurgia"][0]
            if f[sur_person] == 4 or s["Zuzana"] == "pediatria":
                continue
            sols.append((s, f))
    assert len(sols) == 1, f"Expected unique zebra solution, got {sols}"
    # Verify exact assignments from unique solution:
    s0, f0 = sols[0]
    assert s0["Jana"] == "neurológia" and f0["Jana"] == 2
    assert s0["Zuzana"] == "kardiológia" and f0["Zuzana"] == 1
    assert s0["Marek"] == "chirurgia" and f0["Marek"] == 3
    assert s0["Peter"] == "pediatria" and f0["Peter"] == 4
    # VSP #30: 5 books A,B,C,D,E on shelf 1..5
    sols2 = []
    for perm in itertools.permutations(["A", "B", "C", "D", "E"]):
        pos = {b: i + 1 for i, b in enumerate(perm)}
        if pos["A"] != 1 and pos["E"] != 5:
            if pos["B"] < pos["C"] and abs(pos["D"] - pos["E"]) == 1 and pos["E"] < pos["D"]:
                if pos["C"] == 2 and pos["A"] == 5:
                    sols2.append(perm)
    assert len(sols2) == 1, f"Expected unique shelf solution, got {sols2}"
    assert sols2[0] == ("B", "C", "E", "D", "A")
    # Tighten VSP #30 with "E je naľavo od D" so position is unique: ('B','C','E','D','A') -> E is 3rd, D is 4th!


def build_bio():
    raw = [
        ("JLFUK_BIO_01", "Cytológia", "Ktoré organely eukaryotickej bunky sa označujú ako semiautonómne, pretože majú vlastnú DNA a vlastný proteosyntetický aparát?", ["Golgiho aparát a lyzozómy", "Mitochondrie a plastidy", "Endoplazmatické retikulum a peroxizómy", "Ribozómy a centrioly"], 1, "Mitochondrie a plastidy majú vlastnú kruhovú DNA prokaryotického typu a 70S ribozómy (endosymbiotická teória)."),
        ("JLFUK_BIO_02", "Cytológia", "Čím sa typicky vyznačuje bakteriálna (prokaryotická) bunka na rozdiel od živočíšnej bunky?", ["Prítomnosťou mitochondrií a lyzozómov", "Lineárnymi chromozómami uzavretými v jadrovej membráne", "Bunkovou stenou obsahujúcou peptidoglykán a 70S ribozómami", "Prítomnosťou chloroplastov s tylakoidmi"], 2, "Baktérie majú bunkovú stenu z peptidoglykánu (mureínu), 70S ribozómy a nemajú jadrový obal ani membránové organely."),
        ("JLFUK_BIO_03", "Bunkový cyklus", "Čo sa odohráva počas anafázy mitózy?", ["Replikácia jadrovej DNA", "Usporiadanie chromozómov do ekvatoriálnej roviny", "Rozchod sesterských chromatíd k opačným pólom bunky", "Rozpad jadierka a kondenzácia chromatínu"], 2, "V anafáze mitózy sa skrátia vlákna deliaceho vretienka a sesterské chromatidy (budúce dcérske chromozómy) putujú k opačným pólom."),
        ("JLFUK_BIO_04", "Cytológia", "Ako pracuje sodno-draselná pumpa (Na⁺/K⁺-ATPáza) v plazmatickej membráne?", ["Pasívne prepúšťa Na⁺ do bunky po koncentračnom spáde bez spotreby ATP", "Aktívne prenáša 3 ióny Na⁺ von z bunky a 2 ióny K⁺ do bunky za spotreby ATP", "Aktívne prenáša 2 ióny Na⁺ do bunky a 3 ióny K⁺ von z bunky", "Zabezpečuje pinocytózu makromolekúl bez hydrolýzy ATP"], 1, "Na⁺/K⁺-ATPáza je primárny aktívny transport: čerpá 3 Na⁺ z bunky a 2 K⁺ do bunky proti elektrochemickému gradientu za spotreby 1 ATP."),
        ("JLFUK_BIO_05", "Chemické zloženie buniek", "Ktorá kovalentná väzba sa najvýznamnejšie podieľa na stabilizácii terciárnej (priestorovej) štruktúry mnohých bielkovín?", ["Fosfodiesterová väzba", "Glykozidová väzba", "Disulfidický mostík medzi zvyškami cysteínu", "Esterová väzba medzi glycerínom a mastnou kyselinou"], 2, "Disulfidické mostíky (-S-S-) vznikajú oxidáciou tiolových skupín dvoch cysteínových zvyškov a kovalentne stabilizujú terciárnu (príp. kvartérnu) štruktúru proteínov."),
        ("JLFUK_BIO_06", "Mikrobiológia", "Ktoré tvrdenie správne charakterizuje retrovírusy (napr. vírus HIV)?", ["Obsahujú dvojvláknovú DNA a rozmnožujú sa binárnym delením", "Nesú RNA genóm a pomocou reverznej transkriptázy prepisujú RNA do DNA", "Neinfikujú eukaryotické bunky, napádajú iba baktérie", "Obsahujú vlastné 70S ribozómy na nezávislú syntézu kapsidových bielkovín"], 1, "Retrovírusy sú obalené RNA vírusy, ktoré enzýmom reverzná transkriptáza prepisujú svoju RNA do provírusovej DNA."),
        ("JLFUK_BIO_07", "Mikrobiológia", "Ktoré z uvedených ochorení človeka je vyvolané prvokom (jednobunkovým eukaryotom), a nie baktériou ani vírusom?", ["Lymská borelióza", "Malária", "Tetanus", "Kliešťová encefalitída"], 1, "Pôvodcom malárie je výtrusovec Plasmodium (prvok). Borelióza a tetanus sú bakteriálne, kliešťová encefalitída je vírusová."),
        ("JLFUK_BIO_08", "Botanika", "Aká je hlavná funkcia lyka (floému) v cievnych zväzkoch vyšších rastlín?", ["Vedenie vody a rozpustených minerálnych látok z koreňov do listov", "Rozvádzanie organických asimilátov z listov na miesta spotreby a zásob", "Mechanické spevnenie stonky pomocou mŕtvych sklerenchymatických buniek", "Príjem vzdušného dusíka cez prieduchy"], 1, "Floém (lyko) tvoria živé sitkovice so sprievodnými bunkami; vedie organické látky (najmä sacharózu) z miesta syntézy do ostatných častí rastliny."),
        ("JLFUK_BIO_09", "Botanika", "Ktoré látky vznikajú priamo ako produkty svetelnej (primárnej) fázy fotosyntézy v tylakoidoch chloroplastov?", ["Glukóza a oxid uhličitý", "ATP, NADPH + H⁺ a molekulový kyslík", "Škrob a kyselina pyrohroznová", "Iba ADP a anorganický fosfát"], 1, "Svetelná fáza fotosyntézy zabezpečuje fotolýzu vody (uvoľnenie O₂), redukciu NADP⁺ na NADPH + H⁺ a fotofosforyláciu ADP na ATP."),
        ("JLFUK_BIO_10", "Botanika", "Ktorý znak je charakteristický pre nahosemenné rastliny (napr. borovica lesná)?", ["Vajíčka ležia voľne na plodolistoch a netvoria pravé plody", "Vajíčka sú uzavreté v semenníku piestika", "Majú dvojité oplodnenie za vzniku triploidného endospermu", "Koreňovú sústavu tvorí vždy iba zväzkovitý koreň"], 0, "Nahosemenné rastliny nemajú piestik ani uzavretý semenník; vajíčka sú nahé na šupinách (plodolistoch) a semená nie sú chránené oplodím."),
        ("JLFUK_BIO_11", "Mikrobiológia a huby", "Aká je hlavná stavebná látka bunkovej steny húb a aká je ich typická zásobná látka?", ["Celulóza a škrob", "Chitín a glykogén", "Peptidoglykán a inulín", "Lignín a sacharóza"], 1, "Huby majú bunkovú stenu tvorenú prevažne chitínom (ako článkonožce) a ako zásobný polysacharid ukladajú glykogén (ako živočíchy)."),
        ("JLFUK_BIO_12", "Zoológia", "Ktorý znak správne opisuje ploskavce (Platyhelminthes)?", ["Majú pravú druhotnú telovú dutinu (célom) a uzavretú cievnu sústavu", "Nemajú telovú dutinu (priestor je vyplnený mezenchýmom) a vylučujú protonefrídiami", "Majú homonómnu článkovanosť tela a metanefrídie", "Sú výlučne morské živočíchy s vápenatou schránkou"], 1, "Ploskavce sú acélomáty: priestor medzi telovou stenou a tráviacou dutinou vypĺňa parenchým/mezenchým a osmoreguláciu zabezpečujú protonefrídie."),
        ("JLFUK_BIO_13", "Zoológia", "Ktorá kombinácia znakov platí pre pavúkovce (Arachnida)?", ["Tri páry končatín, jeden pár tykadiel, zložené oči", "Štyri páry kráčavých končatín, telo rozdelené na hlavohruď a bruško, bez tykadiel", "Päť párov končatín, dýchanie žiabrami, dva páry tykadiel", "Článkované telo bez končatín s chápadlami okolo ústneho otvoru"], 1, "Pavúkovce (klepietkavce) majú telo rozlíšené na hlavohruď a bruško, klepietka (chelicery), hmatadlá (pedipalpy), 4 páry kráčavých nôh a žiadne tykadlá."),
        ("JLFUK_BIO_14", "Zoológia", "Ako je usporiadané srdce dospelých obojživelníkov?", ["Jedna predsieň a jedna komora, cez ktorú prúdi iba odkysličená krv", "Dve predsiene a jedna komora, v ktorej dochádza k čiastočnému miešaniu krvi", "Dve predsiene a dve komory úplne oddelené priehradkou", "Rúrkovité srdce na chrbtovej strane tela s otvoreným obehom"], 1, "Obojživelníky majú trojdielne srdce (pravá a ľavá predsieň + spoločná komora), preto sú dva obehy oddelené len čiastočne."),
        ("JLFUK_BIO_15", "Biológia človeka", "Prečo zrelé ľudské červené krvinky (erytrocyty) získavajú energiu výlučne anaeróbnou glykolýzou?", ["Pretože neobsahujú kyslík", "Pretože v priebehu dozrievania stratili jadro aj mitochondrie", "Pretože ich enzýmy pracujú iba pri teplote nad 40 °C", "Pretože glukóza nemôže vstúpiť do erytrocytu"], 1, "Zrelé ľudské erytrocyty nemajú jadro ani mitochondrie, čím uvoľňujú priestor pre hemoglobín a samotný transportovaný O₂ nespotrebúvajú."),
        ("JLFUK_BIO_16", "Biológia človeka", "Koľko krčných, hrudných a driekových stavcov má spravidla zdravý dospelý človek?", ["5 krčných, 12 hrudných, 7 driekových", "7 krčných, 12 hrudných, 5 driekových", "7 krčných, 10 hrudných, 5 driekových", "8 krčných, 12 hrudných, 4 driekové"], 1, "Ľudská chrbtica sa štandardne skladá zo 7 krčných, 12 hrudných, 5 driekových stavcov, krížovej kosti (5 zrastených) a kostrče (4–5 zrastených)."),
        ("JLFUK_BIO_17", "Biológia človeka", "Ktoré dva hlavné kontraktilné proteíny sa po sebe kĺžu pri kontrakcii kostrovej svaloviny?", ["Kolagén a elastín", "Aktín a myozín", "Fibrinogén a trombín", "Keratín a tubulín"], 1, "Sarkoméra priečne pruhovaného svalu je tvorená tenkými filamentmi aktínu a hrubými filamentmi myozínu, ktoré sa za spotreby ATP po sebe zasúvajú."),
        ("JLFUK_BIO_18", "Biológia človeka", "Ktoré bunky imunitného systému sa diferencujú na plazmatické bunky produkujúce špecifické protilátky?", ["Neutrofilné granulocyty", "Cytotoxické T-lymfocyty", "B-lymfocyty", "Erytroblasty"], 2, "B-lymfocyty po aktivácii antigénom proliferujú a diferencujú sa na plazmatické bunky, ktoré syntetizujú imunoglobulíny (špecifickú humorálnu imunitu)."),
        ("JLFUK_BIO_19", "Biológia človeka", "Ktorou cievou priteká okysličená krv z pľúc späť do srdca?", ["Pľúcnou tepnou do pravej predsiene", "Pľúcnymi žilami do ľavej predsiene", "Hornou dutou žilou do pravej predsiene", "Aortou do ľavej komory"], 1, "Malý (pľúcny) krvný obeh vedie odkysličenú krv pľúcnym kmeňom z pravej komory do pľúc a okysličenú krv štyrmi pľúcnymi žilami do ľavej predsiene."),
        ("JLFUK_BIO_20", "Biológia človeka", "Čo zahŕňa vitálna kapacita pľúc (VC)?", ["Celkový objem pľúc vrátane reziduálneho vzduchu", "Maximálny objem vzduchu, ktorý možno vydýchnuť po najhlbšom nádychu", "Iba množstvo vzduchu vydýchnuté pri pokojnom výdychu", "Rozdiel medzi minútovou ventiláciou a mŕtvym priestorom"], 1, "VC = TV + IRV + ERV (dychový objem + inspiračný rezervný objem + exspiračný rezervný objem). Reziduálny objem sa do VC nezapočítava."),
        ("JLFUK_BIO_21", "Biológia človeka", "Ktorá dvojica enzým – miesto pôsobenia v tráviacej sústave človeka je správna?", ["Pepsín – tenké črevo (zásadité prostredie)", "Ptyalín (slinná amyláza) – ústna dutina (štiepenie škrobu)", "Trypsín – žalúdok (aktivovaný HCl)", "Laktáza – pečeň (emulgácia lipidov)"], 1, "Slinná amyláza (ptyalín) začína štiepiť škrob v ústnej dutine; pepsín pôsobí v žalúdku a trypsín v tenkom čreve."),
        ("JLFUK_BIO_22", "Biológia človeka", "Akú hlavnú úlohu plní žlč pri trávení potravy?", ["Obsahuje lipázu, ktorá hydrolyzuje triacylglyceroly na glycerol a mastné kyseliny", "Pomocou žlčových kyselín emulguje tuky na malé kvapôčky a zväčšuje tak povrch pre lipázu", "Štiepi bielkoviny na oligopeptidy pomocou pepsínu", "Neutralizuje zásaditú šťavu dvanástnika pomocou HCl"], 1, "Žlč sa tvorí v pečeni, neobsahuje tráviace enzýmy, ale soli žlčových kyselín znižujú povrchové napätie tukov a emulgujú ich."),
        ("JLFUK_BIO_23", "Biológia človeka", "Čo za fyziologických okolností neobsahuje primárny moč v Bowmanovom puzdre nefrónu?", ["Glukózu a aminokyseliny", "Močovinu a sodné ióny", "Plazmatické bielkoviny veľkej molekulovej hmotnosti a krvné bunky", "Vodu a chloridové ióny"], 2, "Glomerulárna filtrácia cez bazálnu membránu a podocyty neprepúšťa za normálneho stavu krvné bunky ani väčšinu plazmatických bielkovín."),
        ("JLFUK_BIO_24", "Biológia človeka", "Ktorý účinok vyvoláva aktivácia sympatika v autonómnom nervovom systéme?", ["Zúženie zreníc (mióza) a spomalenie tepu", "Zrýchlenie srdcovej frekvencie, rozšírenie priedušiek a útlm trávenia", "Zvýšenie sekrécie slín a peristaltiky čriev", "Zníženie krvného tlaku a glykogenolýzy"], 1, "Sympatikus pripravuje organizmus na záťaž ('fight or flight'): zvyšuje srdcovú frekvenciu a tlak, dilatuje bronchy i zrenice a tlmí motilitu GIT."),
        ("JLFUK_BIO_25", "Biológia človeka", "Ktoré fotoreceptory sietnice sú zodpovedné za ostré farebné videnie pri dostatočnom osvetlení?", ["Tyčinky obsahujúce rodopsín", "Čapíky sústredené najmä v žltej škvrne (macula lutea)", "Gangliové bunky slepej škvrny", "Pigmentový epitel cievovky"], 1, "Čapíky (3 typy podľa citlivosti na vlnové dĺžky) umožňujú farebné fotopické videnie a najhustejšie sú v centrálnej jamke žltej škvrny."),
        ("JLFUK_BIO_26", "Biológia človeka", "Ktorý hormón priamo zvyšuje hladinu vápenatých iónov (Ca²⁺) v krvi uvoľňovaním vápnika z kostí a znížením jeho vylučovania obličkami?", ["Kalcitonín", "Parathormón", "Aldosterón", "Inzulín"], 1, "Parathormón produkovaný prištítnyni telieskami zvyšuje kalcémiu (Ca²⁺ v krvi); jeho antagonistom je kalcitonín zo štítnej žľazy."),
        ("JLFUK_BIO_27", "Biológia človeka", "Ktoré dva hormóny sa syntetizujú v hypotalame a do krvného obehu sa uvoľňujú zo zadného laloka hypofýzy (neurohypofýzy)?", ["Prolaktín a tyreotropný hormón (TSH)", "Antidiuretický hormón (vazopresín) a oxytocín", "Somatotropín a kortizol", "Folikulostimulačný (FSH) a luteinizačný hormón (LH)"], 1, "ADH a oxytocín vznikajú v neurosekrečných jadrách hypotalamu a axónmi sa transportujú do neurohypofýzy, kde sa skladujú a uvoľňujú."),
        ("JLFUK_BIO_28", "Rozmnožovanie a vývin", "Koľko funkčných pohlavných buniek vznikne meiotickým delením z jedného primárneho spermatocytu a koľko z jedného primárneho oocytu?", ["4 spermie a 4 zrelé vajíčka", "2 spermie a 1 zrelé vajíčko", "4 spermie a 1 zrelé vajíčko (+ pólové telieska)", "1 spermia a 4 vajíčka"], 2, "Pri spermatogenéze vznikajú 4 rovnocenné spermie, pri oogenéze prebieha nerovnomerné delenie cytoplazmy za vzniku 1 veľkého vajíčka a pólových teliesok."),
        ("JLFUK_BIO_29", "Molekulárna biológia", "Analýza dvojvláknovej DNA ukázala, že obsahuje 22 % cytozínu. Aké je percentuálne zastúpenie adenínu v tejto DNA?", ["22 %", "28 %", "44 %", "56 %"], 1, "Podľa Chargaffových pravidiel v dsDNA platí C = G = 22 %, spolu C + G = 44 %. Zvyšných 56 % tvorí A + T rovným dielom => A = 28 %."),
        ("JLFUK_BIO_30", "Molekulárna biológia", "Ktorý kodón mRNA je komplementárny k antikodónu tRNA 3'-UAC-5'?", ["5'-ATG-3'", "5'-AUG-3'", "5'-UAG-3'", "5'-CAU-3'"], 1, "RNA používa uracil (U) namiesto tymínu (T) a párovanie je antiparalelné: 3'-U-A-C-5' na tRNA sa páruje s 5'-A-U-G-3' na mRNA."),
        ("JLFUK_BIO_31", "Genetika", "Pri krížení dvoch dihybridov (AaBb × AaBb) s úplnou dominanciou a voľnou kombinovateľnosťou alel aký je očakávaný podiel potomstva s oboma recesívnymi znakmi (genotyp aabb)?", ["1/4 (25 %)", "3/16 (18,75 %)", "1/16 (6,25 %)", "9/16 (56,25 %)"], 2, "Fenotypový štiepny pomer pri AaBb × AaBb je 9 : 3 : 3 : 1. Najmenšia skupina aabb tvorí 1/16 = 6,25 % potomstva."),
        ("JLFUK_BIO_32", "Genetika človeka", "Matka má krvnú skupinu A (genotyp Iᴬi) a otec má krvnú skupinu B (genotyp Iᴮi). Ktoré krvné skupiny môžu mať ich biologické deti?", ["Iba AB", "Iba A alebo B", "A, B alebo AB, nikdy nie 0", "Všetky štyri skupiny: A, B, AB aj 0"], 3, "Krížením Iᴬi × Iᴮi vznikajú genotypy IᴬIᴮ (AB), Iᴬi (A), Iᴮi (B) a ii (0) s rovnakou pravdepodobnosťou po 25 %."),
        ("JLFUK_BIO_33", "Genetika človeka", "Otec trpí hemofíliou (X-viazaná recesívna choroba) a matka je zdravá neprenašačka. Aká je pravdepodobnosť ochorenia u ich detí?", ["Všetci synovia budú chorí, všetky dcéry zdravé neprenašačky", "Všetci synovia budú zdraví a všetky dcéry budú prenášačky", "Polovica synov aj polovica dcér bude chorá", "Všetky deti budú choré"], 1, "Otec (XʰY) odovzdáva synom chromozóm Y (od zdravej matky XᴴXᴴ dostanú Xᴴ -> zdraví XᴴY) a všetkým dcéram odovzdá Xʰ (zdravé prenášačky XᴴXʰ)."),
        ("JLFUK_BIO_34", "Populačná genetika", "V populácii v Hardyho-Weinbergovej rovnováhe má 9 % jedincov autozomálne recesívnu vlastnosť. Aké percento populácie tvoria zdraví heterozygoti (prenášači)?", ["21 %", "30 %", "42 %", "49 %"], 2, "q² = 0,09 => q = 0,3; p = 1 - 0,3 = 0,7. Podiel heterozygotov je 2pq = 2 × 0,7 × 0,3 = 0,42, teda 42 %."),
        ("JLFUK_BIO_35", "Cytogenetika", "Ktorý karyotyp zodpovedá Downovmu syndrómu u muža?", ["45,XY,-21", "47,XY,+21", "47,XXY", "45,X0"], 1, "Downov syndróm je najčastejšie spôsobený trizómiou 21. chromozómu; u muža sa zapisuje karyotypom 47,XY,+21."),
        ("JLFUK_BIO_36", "Biotechnológie", "Aký je účel polymerázovej reťazovej reakcie (PCR) v molekulárnej biológii?", ["Rozdelenie bielkovín podľa elektrického náboja", "Cielené namnoženie (amplifikácia) špecifického úseku DNA in vitro", "Syntéza lipidovej dvojvrstvy v laboratóriu", "Zníženie počtu chromozómov pred meiózou"], 1, "PCR umožňuje v cykloch denaturácie, nasadnutia primerov a elongácie pomocou termostabilnej DNA polymerázy exponenciálne namnožiť vybraný úsek DNA."),
        ("JLFUK_BIO_37", "Evolučná biológia", "Krídlo vtáka a krídlo včely plnia podobnú funkciu (let), ale vznikli nezávisle z odlišných vývojových základov. Ako nazývame takéto orgány?", ["Homológne orgány (divergentná evolúcia)", "Analógne orgány (konvergentná evolúcia)", "Rudimentárne orgány", "Atavizmy"], 1, "Analógne orgány majú rovnakú funkciu pri odlišnom pôvode a stavbe (výsledok konvergencie); homológne majú spoločný pôvod."),
        ("JLFUK_BIO_38", "Ekológia", "Ako označujeme ekologický vzťah medzi koreňmi lesných stromov a vláknami húb (mykoríza), z ktorého profitujú oba organizmy?", ["Komenzalizmus", "Parazitizmus", "Mutualizmus", "Amensalizmus"], 2, "Pri mykoríze huba dodáva rastline vodu a minerálne živiny, kým rastlina dodáva hube organické asimiláty — ide o obojstranne prospešný mutualizmus."),
        ("JLFUK_BIO_39", "Ekológia", "Približne koľko percent energie z jednej trofickej úrovne ekosystému sa zabuduje do biomasy bezprostredne nasledujúcej (vyššej) trofickej úrovne?", ["Približne 10 %", "Približne 50 %", "Približne 75 %", "Takmer 100 %"], 0, "Podľa Lindemanovho pravidla ekologickej účinnosti prechádza do vyššej trofickej úrovne v priemere okolo 10 % energie; zvyšok sa stratí dýchaním ako teplo a nestrávené zvyšky."),
        ("JLFUK_BIO_40", "Ekológia", "Ktoré organizmy žijúce v koreňových hľuzkách bôbovitých rastlín (napr. hrach, ďatelina) dokážu viazať vzdušný dusík (N₂)?", ["Nitrifikačné huby rodu Penicillium", "Symbiotické baktérie rodu Rhizobium", "Zelené jednobunkové riasy", "Baktériofágy"], 1, "Hľuzkové baktérie rodu Rhizobium obsahujú enzým nitrogenázu, ktorým redukujú atmosférický dusík N₂ na amónnu formu využiteľnú rastlinou."),
    ]

    chem_raw = [
        ("JLFUK_CHEM_01", "Štruktúra atómu", "Aký je maximálny počet elektrónov v elektrónovej vrstve atómu s hlavným kvantovým číslom n = 3?", ["8", "10", "18", "32"], 2, "Maximálna kapacita n-tej vrstvy je 2n². Pre n = 3 platí 2 × 3² = 18 elektrónov (orbitály 3s, 3p, 3d)."),
        ("JLFUK_CHEM_02", "Periodická sústava", "V ktorom rade sú prvky usporiadané podľa rastúcej elektronegativity?", ["F – Cl – Br – I", "Si – P – S – Cl", "O – N – C – B", "K – Na – Li – Rb"], 1, "V perióde zľava doprava elektronegativita rastie: Si (1,9) < P (2,2) < S (2,6) < Cl (3,2). Ostatné rady klesajú alebo sú pomiešané."),
        ("JLFUK_CHEM_03", "Chemická väzba", "Ktorý typ hybridizácie atómových orbitálov uhlíka a aký geometrický tvar má molekula metánu (CH₄)?", ["sp³, tetraéder", "sp², rovinný trojuholník", "sp, lineárny tvar", "sp³d, trigonálna bipyramída"], 0, "Uhlík v metáne tvorí štyri ekvivalentné jednoduché σ-väzby v hybridizácii sp³, čo dáva pravidelný štvorsten (tetraéder) s väzbovým uhlom 109,5°."),
        ("JLFUK_CHEM_04", "Anorganické názvoslovie", "Aký je správny chemický vzorec hydrogénfosforečnanu vápenatého?", ["Ca(H₂PO₄)₂", "CaHPO₄", "Ca₃(PO₄)₂", "CaH₂PO₃"], 1, "Anión hydrogénfosforečnanu má náboj 2− (HPO₄²⁻) a vápenatý katión je Ca²⁺, teda vzorec je CaHPO₄."),
        ("JLFUK_CHEM_05", "Koordinačné zlúčeniny", "Aké je oxidačné číslo atómu železa v koordinačnej zlúčenine K₄[Fe(CN)₆] (hexakyanoželeznatan draselný)?", ["0", "+II", "+III", "+IV"], 1, "4 × (+1) pre K⁺ + x + 6 × (−1) pre CN⁻ = 0 => x = +2 (Feᴵᴵ)."),
        ("JLFUK_CHEM_06", "Stechiometrické výpočty", "Koľko gramov uhličitanu vápenatého (M(CaCO₃) = 100 g·mol⁻¹) sa musí tepelne rozložiť, aby vzniklo 4,48 dm³ CO₂ za normálnych podmienok (Vₘ = 22,4 dm³·mol⁻¹)?", ["10 g", "20 g", "44,8 g", "50 g"], 1, "CaCO₃ → CaO + CO₂. n(CO₂) = 4,48 / 22,4 = 0,2 mol = n(CaCO₃). m(CaCO₃) = 0,2 × 100 = 20 g."),
        ("JLFUK_CHEM_07", "Roztoky", "Koľko gramov čistej vody treba pridať k 200 g 30 % roztoku NaCl, aby vznikol 12 % roztok?", ["120 g", "240 g", "300 g", "500 g"], 2, "Hmotnosť NaCl je 200 × 0,30 = 60 g. Výsledná hmotnosť 12 % roztoku je 60 / 0,12 = 500 g. Treba pridať 500 − 200 = 300 g vody."),
        ("JLFUK_CHEM_08", "Roztoky", "Aká je látková koncentrácia roztoku NaCl (M = 58,5 g·mol⁻¹), ak 250 cm³ tohto roztoku obsahuje 11,7 g rozpusteného NaCl?", ["0,2 mol·dm⁻³", "0,4 mol·dm⁻³", "0,8 mol·dm⁻³", "1,6 mol·dm⁻³"], 2, "n(NaCl) = 11,7 / 58,5 = 0,2 mol. Objem V = 0,25 dm³. Koncentrácia c = n / V = 0,2 / 0,25 = 0,8 mol·dm⁻³."),
        ("JLFUK_CHEM_09", "Acidobázické deje", "Aké je pH vodného roztoku hydroxidu bárnatého Ba(OH)₂ s koncentráciou c = 0,005 mol·dm⁻³ (pri úplnej disociácii)?", ["2,3", "11,7", "12,0", "13,0"], 2, "Ba(OH)₂ disociuje na Ba²⁺ + 2 OH⁻, takže [OH⁻] = 2 × 0,005 = 0,01 = 10⁻² mol·dm⁻³. pOH = 2, pH = 14 − 2 = 12,0."),
        ("JLFUK_CHEM_10", "Hydrolýza solí", "Vodný roztok ktorej soli bude reagovať zásadito (pH > 7)?", ["NH₄Cl", "NaNO₃", "CH₃COONa", "FeCl₃"], 2, "Octan sodný (CH₃COONa) je soľ slabej kyseliny (octovej) a silnej zásady (NaOH); octanový anión hydrolyzuje za vzniku OH⁻."),
        ("JLFUK_CHEM_11", "Redoxné reakcie", "Koľko elektrónov prijme jeden manganistanový anión (MnO₄⁻) pri redukcii na katión Mn²⁺ v kyslom prostredí?", ["2 elektróny", "3 elektróny", "5 elektrónov", "7 elektrónov"], 2, "Mangán prechádza z oxidačného čísla +VII (v MnO₄⁻) do +II (Mn²⁺), takže prijíma 5 elektrónov."),
        ("JLFUK_CHEM_12", "Chemická rovnováha", "Pre rovnovážnu exotermickú reakciu 2 SO₂(g) + O₂(g) ⇄ 2 SO₃(g) (ΔH < 0) ktoré podmienky posunú rovnováhu v prospech vzniku SO₃?", ["Zvýšenie tlaku a zníženie teploty", "Zníženie tlaku a zvýšenie teploty", "Pridanie inertného argónu pri konštantnom objeme", "Iba pridanie katalyzátora"], 0, "Na strane produktov sú 2 móly plynu oproti 3 mólom reaktantov (zvýšenie tlaku posunie doprava) a reakcia je exotermická (zníženie teploty podporí dopredný dej)."),
        ("JLFUK_CHEM_13", "Kinetika", "Ako ovplyvní pridanie vhodného katalyzátora vratnú chemickú reakciu?", ["Zvýši rovnovážnu konštantu K", "Zníži aktivačnú energiu Eₐ doprednej aj spätnej reakcie a urýchli dosiahnutie rovnováhy", "Zmení reakčnú entalpiu ΔH na zápornejšiu hodnotu", "Posunie rovnováhu vždy smerom k produktom"], 1, "Katalyzátor znižuje aktivačnú energiu pre obe smery rovnako, preto mení rýchlosť dosiahnutia rovnováhy, ale nie termodynamiku (ΔH ani K)."),
        ("JLFUK_CHEM_14", "Elektrochémia", "Ktorý z uvedených kovov NEVYTLÁČA vodík zo zriedenej kyseliny chlorovodíkovej?", ["Zinok (Zn)", "Horčík (Mg)", "Železo (Fe)", "Meď (Cu)"], 3, "Meď má kladný štandardný redukčný potenciál (leží v Beketovovom rade za vodíkom), preto s neoxidujúcimi kyselinami ako zriedená HCl vodík neuvoľňuje."),
        ("JLFUK_CHEM_15", "Anorganická chémia", "Ktoré poradie správne zachytáva rastúcu silu vodných roztokov halogenovodíkových kyselín?", ["HI < HBr < HCl < HF", "HF < HCl < HBr < HI", "HCl < HF < HBr < HI", "HF < HI < HBr < HCl"], 1, "S rastúcim polomerom halogénu klesá väzbová energia H–X, preto najochotnejšie odštepuje protón HI a najslabšia z nich je HF (tvorí aj vodíkové mostíky)."),
        ("JLFUK_CHEM_16", "Organická chémia", "Aký je molekulový vzorec uhľovodíka s názvom 2,2,4-trimetylpentán (izooktán)?", ["C₈H₁₆", "C₈H₁₈", "C₇H₁₆", "C₉H₂₀"], 1, "Pentán má 5 uhlíkov + tri metylové skupiny (3 C) = 8 uhlíkov; ide o nasýtený alkán (CₙH₂ₙ₊₂), teda C₈H₁₈."),
        ("JLFUK_CHEM_17", "Izoméria", "Ktorá z nasledujúcich zlúčenín môže vytvárať cis-trans (E/Z) stereoizoméry?", ["But-1-én", "2-metylpropén", "But-2-én", "Propán"], 2, "Pre cis/trans izomériu musí mať každý uhlík dvojitej väzby dva rôzne substituenty. But-2-én (CH₃–CH=CH–CH₃) túto podmienku spĺňa."),
        ("JLFUK_CHEM_18", "Reakcie uhľovodíkov", "Aký je charakteristický mechanizmus reakcie benzénu s brómom v prítomnosti FeBr₃?", ["Radikálová substitúcia (S_R)", "Elektrofilná substitúcia (S_E)", "Elektrofilná adícia (A_E)", "Nukleofilná eliminácia (E2)"], 1, "Aromatický systém benzénu sa snaží zachovať stabilný konjugovaný 6π-elektrónový kruh, preto s elektrofilom (Br⁺ z Br₂/FeBr₃) podlieha elektrofilnej substitúcii."),
        ("JLFUK_CHEM_19", "Kyslíkaté deriváty", "Aký produkt vznikne miernou oxidáciou sekundárneho alkoholu (napr. propán-2-olu)?", ["Aldehyd", "Karboxylová kyselina", "Ketón", "Éter"], 2, "Primárne alkoholy sa oxidujú cez aldehyd na kyselinu, kým sekundárne alkoholy sa oxidujú na ketóny (z propán-2-olu vzniká acetón)."),
        ("JLFUK_CHEM_20", "Karbonylové zlúčeniny", "Ktorá zlúčenina poskytne pozitívnu reakciu s Tollensovým činidlom (vylúčenie strieborného zrkadla)?", ["Acetón (propán-2-ón)", "Etanal (acetaldehyd)", "Dietyléter", "Kyselina propánová"], 1, "Aldehydy (ako etanal) sa ľahko oxidujú na karboxylové kyseliny, čím redukujú [Ag(NH₃)₂]⁺ na kovové striebro; ketóny za miernych podmienok nereagujú."),
        ("JLFUK_CHEM_21", "Karboxylové kyseliny", "Aký dej prebieha pri zahrievaní tuku (triacylglycerolu) s nadbytkom vodného roztoku NaOH?", ["Vratná esterifikácia", "Zmydeľňovanie (alkalická hydrolýza esterov za vzniku glycerolu a solí mastných kyselín)", "Hydrogenácia dvojitých väzieb na nasýtené", "Dehydratácia za vzniku anhydridov"], 1, "Alkalická hydrolýza triacylglycerolov (zmydeľňovanie) je nevratná reakcia poskytujúca glycerol a sodné soli vyšších karboxylových kyselín (mydlá)."),
        ("JLFUK_CHEM_22", "Funkčné deriváty", "Čo vznikne úplnou hydrolýzou anhydridu kyseliny octovej (CH₃CO–O–COCH₃)?", ["1 mol etanolu a 1 mol kyseliny octovej", "2 móly kyseliny octovej", "1 mol acetamidu a 1 mol vody", "Acetón a oxid uhličitý"], 1, "Hydrolýzou karboxylového anhydridu pôsobením jednej molekuly H₂O vznikajú dve molekuly príslušnej karboxylovej kyseliny."),
        ("JLFUK_CHEM_23", "Heterocykly", "Ktorý heterocyklický základ tvorí kostru adenínu a guanínu v nukleových kyselinách?", ["Pyrimidín", "Purín", "Pyridín", "Porfín"], 1, "Adenín a guanín sú purínové bázy (bicyklický systém pyrimidínu a imidazolu), kým cytozín, tymín a uracil sú pyrimidínové bázy."),
        ("JLFUK_CHEM_24", "Sacharidy", "Ktorý z uvedených disacharidov NEPATRÍ medzi redukujúce cukry?", ["Maltóza", "Laktóza", "Celobióza", "Sacharóza"], 3, "V sacharóze sú oba anomérne uhlíky (C1 glukózy aj C2 fruktózy) viazané v glykozidovej väzbe, takže nemá voľnú poloacetálovú hydroxylovú skupinu."),
        ("JLFUK_CHEM_25", "Lipidy", "Prečo fosfolipidy spontánne tvoria vo vodnom prostredí biologické dvojvrstvy?", ["Sú kompletne nerozpustné a nepolárne vo všetkých častiach molekuly", "Sú amfifilné — majú hydrofilnú fosfátovú hlavu a hydrofóbne reťazce mastných kyselín", "Tvoria kovalentné disulfidické väzby medzi susednými lipidmi", "Obsahujú výlučne krátke sacharidové reťazce"], 1, "Amfipatický (amfifilný) charakter fosfolipidov spôsobuje orientáciu hydrofóbnych chvostov dovnútra dvojvrstvy a polárnych hláv smerom k vode."),
        ("JLFUK_CHEM_26", "Bielkoviny", "Ktorá z nasledujúcich proteinogénnych aminokyselín nie je opticky aktívna (nemá chirálny α-uhlík)?", ["Alanín", "Serín", "Glycín", "Cysteín"], 2, "Glycín (kyselina 2-aminooctová, H₂N–CH₂–COOH) má na α-uhlíku dva atómy vodíka, preto nie je chirálny."),
        ("JLFUK_CHEM_27", "Nukleové kyseliny", "Z čoho sa skladá nukleozid na rozdiel od nukleotidu?", ["Iba z dusíkatej bázy a zvyšku kyseliny fosforečnej", "Z dusíkatej bázy a pentózy (bez zvyšku kyseliny fosforečnej)", "Z troch fosfátových skupín bez cukru", "Z aminokyseliny a ribózy"], 1, "Nukleozid = dusíkatá báza + pentóza (ribóza alebo deoxyribóza); po pripojení fosfátu vzniká nukleotid."),
        ("JLFUK_CHEM_28", "Enzýmy a vitamíny", "Ktorý vitamín je nevyhnutný pre syntézu funkčných faktorov zrážania krvi v pečeni a patrí medzi vitamíny rozpustné v tukoch?", ["Vitamín C", "Vitamín B₁₂", "Vitamín K", "Kyselina listová (B₉)"], 2, "Vitamín K (fylochinón) je koenzým γ-karboxylácie pri syntéze protrombínu a ďalších koagulačných faktorov; patrí medzi A, D, E, K rozpustné v tukoch."),
        ("JLFUK_CHEM_29", "Metabolizmus", "Aký je čistý (netto) zisk molekúl ATP z jednej molekuly glukózy pri anaeróbnej glykolýze v cytoplazme?", ["2 molekuly ATP", "4 molekuly ATP", "32 molekúl ATP", "38 molekúl ATP"], 0, "V prípravnej fáze glykolýzy sa spotrebujú 2 ATP a v ziskovej vzniknú 4 ATP substrátovou fosforyláciou -> čistý zisk sú 2 ATP (plus 2 NADH + 2 pyruváty)."),
        ("JLFUK_CHEM_30", "Metabolizmus", "Čo slúži ako konečný akceptor elektrónov v dýchacom reťazci aeróbnych buniek?", ["Pyruvát", "NAD⁺", "Molekulový kyslík (O₂)", "Citrát"], 2, "V komplexe IV (cytochróm c oxidáze) dýchacieho reťazca sa elektróny prenesú na O₂, ktorý sa s protónmi redukuje na H₂O."),
    ]

    vsp_raw = [
        ("JLFUK_VSP_01", "VŠP – Verbálny (doplňovanie)", "Napriek tomu, že svedkovia pôvodne ______ úplne protichodné opisy páchateľa, vyšetrovateľovi sa podarilo ich výpovede ______ a odhaliť skutočný priebeh udalosti.", ["poskytli – zosúladiť", "odmietli – poprieť", "vyvrátili – zatajiť", "vymysleli – prehliadnuť"], 0, "Kontrast ('napriek tomu') spája protichodné opisy ('poskytli') s úspešným nájdením súvislosti ('zosúladiť')."),
        ("JLFUK_VSP_02", "VŠP – Verbálny (doplňovanie)", "Kto chce v diskusii argumentovať ______, musí sa vyhýbať osobným útokom a držať sa ______ faktov.", ["vecne – overiteľných", "emotívne – vymyslených", "stručne – protirečivých", "chaoticky – nejasných"], 0, "Logický kontext odborného argumentovania vyžaduje vecný prístup a overiteľné fakty."),
        ("JLFUK_VSP_03", "VŠP – Verbálny (doplňovanie)", "Hoci bol nový liek v predklinických testoch ______, klinické štúdie na pacientoch odhalili jeho ______ vedľajšie účinky.", ["sľubný – závažné", "neúčinný – priaznivé", "lacný – bezvýznamné", "toxický – očakávané"], 0, "Spojka 'hoci' vyjadruje opozíciu medzi pozitívnym začiatkom ('sľubný') a negatívnym zistením ('závažné' vedľajšie účinky)."),
        ("JLFUK_VSP_04", "VŠP – Verbálny (doplňovanie)", "Nedostatok spoľahlivých dát často ______ rýchle rozhodnutia a núti vedcov výsledky najprv ______.", ["brzdí – zopakovať", "urýchľuje – zanedbať", "potvrdzuje – zamietnuť", "nahrádza – publikovať"], 0, "Chýbajúce dáta spomaľujú ('brzdí') rozhodovanie a vyžadujú overenie ('zopakovať')."),
        ("JLFUK_VSP_05", "VŠP – Verbálny (analógia)", "TEPLOMER : TEPLOTA = ____________ : ____________", ["kompas : sever", "váha : hmotnosť", "hodiny : minúta", "meter : kilometer"], 1, "Prístroj na meranie danej fyzikálnej veličiny: teplomer meria teplotu rovnako ako váha meria hmotnosť (nie smer ani konkrétnu jednotku)."),
        ("JLFUK_VSP_06", "VŠP – Verbálny (analógia)", "ARCHITEKT : PROJEKT = ____________ : ____________", ["skladateľ : partitúra", "maliar : galéria", "herec : divák", "lekár : pacient"], 0, "Tvorca diela a jeho zápis/návrh pred realizáciou: architekt tvorí projekt, skladateľ tvorí partitúru."),
        ("JLFUK_VSP_07", "VŠP – Verbálny (analógia)", "KORENIE : CHUŤ = ____________ : ____________", ["olej : trenie", "farbivo : farba", "liek : bolesť", "voda : smäd"], 1, "Prísada dodávajúca objektu určitú senzorickú vlastnosť: korenie dodáva chuť, farbivo dodáva farbu."),
        ("JLFUK_VSP_08", "VŠP – Verbálny (analógia)", "EPIZÓDA : SERIÁL = ____________ : ____________", ["strana : kapitola", "veta : slovo", "verš : báseň", "kniha : autor"], 2, "Základná ucelená stavebná jednotka v rámci vyššieho diela: epizóda tvorí seriál, verš tvorí báseň ('strana : kniha' by bolo paralelné, no 'strana : kapitola' môže presahovať)."),
        ("JLFUK_VSP_09", "VŠP – Verbálny (synonymum)", "Vyberte slovo, ktoré sa významom najviac približuje výrazu EFEKTÍVNY v kontexte: 'Zvolili sme efektívny postup liečby.'", ["drahý", "účinný", "zdĺhavý", "náhodný"], 1, "Efektívny v kontexte liečby znamená účinný (prinášajúci želaný účinok pri primeranom vynaložení prostriedkov)."),
        ("JLFUK_VSP_10", "VŠP – Verbálny (antonymum)", "Vyberte slovo, ktoré je významovým opakom slova STABILNÝ v kontexte: 'Pacient má stabilný krvný tlak.'", ["vyrovnaný", "kolísavý", "dlhodobý", "normálny"], 1, "Opakom stabilného (stáleho) tlaku je tlak kolísavý (nestály)."),
        ("JLFUK_VSP_11", "VŠP – Verbálny (synonymum)", "Vyberte slovo s najbližším významom k výrazu EXPLICITNÝ v texte: 'Dohoda obsahuje explicitný zákaz fajčenia.'", ["skrytý", "výslovný", "približný", "dobrovoľný"], 1, "Explicitný znamená výslovne, jasne a priamo vyjadrený (opakom je implicitný)."),
        ("JLFUK_VSP_12", "VŠP – Verbálny (text)", "Text: 'Hoci priemerná dĺžka života za posledné storočie výrazne vzrástla vďaka očkovaniu a hygiene, výskyt civilizačných ochorení stúpa, pretože moderný životný štýl znižuje prirodzený pohyb.' Čo z textu priamo vyplýva?", ["Očkovanie spôsobuje nárast civilizačných ochorení.", "Vyššia dĺžka života viedla k poklesu hygienických štandardov.", "Pokrok v hygiene a očkovaní prispel k predĺženiu priemernej dĺžky života.", "Moderný životný štýl celkovo skrátil ľudský život."], 2, "Možnosť C je priamym zhrnutím prvej vety; ostatné možnosti zamieňajú príčinu a dôsledok alebo textu odporujú."),
        ("JLFUK_VSP_13", "VŠP – Verbálny (text)", "Text: 'Žiadny z testovaných antibiotických prípravkov nezabral na kmeň X. Niektoré kmeňom X rezistentné baktérie však uhynuli po vystavení bakteriofágom.' Ktoré tvrdenie je s textom v rozpore?", ["Na kmeň X nezabralo ani jedno z testovaných antibiotík.", "Časť baktérií rezistentných voči kmeňu X bola citlivá na bakteriofágy.", "Testované antibiotiká boli pri kmeni X neúčinné.", "Všetky skúmané baktérie prežili pôsobenie bakteriofágov."], 3, "Text jasne uvádza, že niektoré baktérie po vystavení bakteriofágom uhynuli, preto tvrdenie 'všetky prežili' je v priamom rozpore."),
        ("JLFUK_VSP_14", "VŠP – Verbálny (logika výroku)", "Ktorý výrok má rovnakú logickú platnosť ako tvrdenie: 'Ak prší, potom je cesta mokrá.'?", ["Ak je cesta mokrá, potom prší.", "Ak neprší, cesta nie je mokrá.", "Ak cesta nie je mokrá, potom neprší.", "Prší práve vtedy, keď je cesta mokrá."], 2, "Implikácia A ⇒ B je logicky ekvivalentná svojej obmene (kontrapozícii) ¬B ⇒ ¬A."),
        ("JLFUK_VSP_15", "VŠP – Verbálny (text)", "Text: 'Štúdia ukázala súvislosť medzi vyššími dávkami kofeínu a kratším hlbokým spánkom u dobrovoľníkov. Autori však upozornili, že ľudia s prirodzene horším spánkom môžu piť viac kávy práve pre únavu.' Aký je hlavný metodologický záver autorov?", ["Kofeín preukázateľne zlepšuje kvalitu hlbokého spánku.", "Pozorovaná korelácia nemusí automaticky znamenať, že kofeín je príčinou zlého spánku.", "Dobrovoľníci v štúdii klamali o množstve vypitej kávy.", "Kofeín nemá žiadny vplyv na bdelosť cez deň."], 1, "Autori pripúšťajú obrátenú kauzalitu, teda korelácia neznamená jednoznačnú kauzalitu."),
        ("JLFUK_VSP_16", "VŠP – Analytický (slovná úloha)", "Tri sestry si rozdelili dedičstvo v pomere 3 : 4 : 5. Ak celková suma bola 360 eur, koľko eur dostala sestra s najväčším podielom?", ["120 eur", "140 eur", "150 eur", "180 eur"], 2, "Počet dielov = 3 + 4 + 5 = 12. Jeden diel = 360 / 12 = 30 eur. Najväčší podiel (5 dielov) = 5 × 30 = 150 eur."),
        ("JLFUK_VSP_17", "VŠP – Analytický (spoločná práca)", "Zariadenie A vyrobí 12 súčiastok za hodinu, zariadenie B vyrobí 18 súčiastok za hodinu. Za koľko hodín vyrobia spolu 150 súčiastok, ak pracujú súčasne rovnakým tempom?", ["4 hodiny", "5 hodín", "6 hodín", "7,5 hodiny"], 1, "Spoločný výkon je 12 + 18 = 30 súčiastok za hodinu. Čas na 150 súčiastok = 150 / 30 = 5 hodín."),
        ("JLFUK_VSP_18", "VŠP – Analytický (percentá)", "Tovar najprv zlacnel o 20 % a následne zdražel o 20 % zo zľavnenej ceny. Ako sa zmenila výsledná cena oproti pôvodnej?", ["Zostala rovnaká.", "Je o 4 % nižšia než pôvodná.", "Je o 4 % vyššia než pôvodná.", "Je o 2 % nižšia než pôvodná."], 1, "Pôvodná cena C -> po zľave 0,8·C -> po zdražení 1,2 × (0,8·C) = 0,96·C, teda pokles o 4 %."),
        ("JLFUK_VSP_19", "VŠP – Analytický (pohyb)", "Auto išlo z mesta A do mesta B rýchlosťou 60 km/h a tou istou trasou späť rýchlosťou 90 km/h. Aká bola jeho priemerná rýchlosť za celú cestu tam a späť?", ["72 km/h", "75 km/h", "78 km/h", "80 km/h"], 0, "Harmonický priemer pre rovnaké vzdialenosti: 2·60·90 / (60 + 90) = 10800 / 150 = 72 km/h."),
        ("JLFUK_VSP_20", "VŠP – Analytický (množiny)", "V skupine 40 študentov chodí 25 na angličtinu, 18 na nemčinu a 5 nechodí na žiadny z týchto dvoch jazykov. Koľko študentov chodí na oba jazyky súčasne?", ["5", "8", "10", "13"], 1, "Aspoň jeden jazyk navštevuje 40 − 5 = 35 študentov. Oba jazyky = 25 + 18 − 35 = 8 študentov."),
        ("JLFUK_VSP_21", "VŠP – Analytický (percentá a zlomky)", "Z celkového počtu 150 uchádzačov uspelo na skúške 60 %. Dve tretiny z úspešných tvorili dievčatá. Koľko dievčat na skúške uspelo?", ["45", "50", "60", "90"], 2, "Počet úspešných = 0,60 × 150 = 90. Počet úspešných dievčat = (2/3) × 90 = 60."),
        ("JLFUK_VSP_22", "VŠP – Analytický (operácia)", "Pre ľubovoľné dve čísla definujme operáciu # takto: a # b = (a + b) · |a − b|. Čomu sa rovná (5 # 2) # 3?", ["126", "324", "432", "504"], 2, "5 # 2 = (5 + 2)·|5 − 2| = 7 × 3 = 21. Potom 21 # 3 = (21 + 3)·|21 − 3| = 24 × 18 = 432."),
        ("JLFUK_VSP_23", "VŠP – Analytický (porovnávanie)", "Porovnajte hodnoty vľavo a vpravo pre reálne číslo x > 1.\nVľavo: (x + 1) / x   |   Vpravo: x / (x + 1)", ["Hodnota vľavo je väčšia než hodnota vpravo.", "Hodnota vpravo je väčšia než hodnota vľavo.", "Obe hodnoty sú rovnaké.", "Nie je možné jednoznačne určiť."], 0, "Pre x > 1 je (x + 1)/x = 1 + 1/x > 1, kým x/(x + 1) < 1, preto je ľavý výraz vždy väčší."),
        ("JLFUK_VSP_24", "VŠP – Analytický (porovnávanie)", "Porovnajte hodnoty vľavo a vpravo, ak n je nezáporné celé číslo (n ≥ 0).\nVľavo: n²   |   Vpravo: 2n", ["Hodnota vľavo je väčšia než hodnota vpravo.", "Hodnota vpravo je väčšia než hodnota vľavo.", "Obe hodnoty sú rovnaké.", "Nie je možné jednoznačne určiť."], 3, "Pre n = 0 sú si rovné (0 = 0), pre n = 1 je vpravo väčšie (1 < 2), pre n = 3 je vľavo väčšie (9 > 6) -> nedá sa jednoznačne určiť."),
        ("JLFUK_VSP_25", "VŠP – Analytický (porovnávanie)", "Porovnajte hodnoty vľavo a vpravo:\nVľavo: 15 % z 240   |   Vpravo: 12 % z 300", ["Hodnota vľavo je väčšia než hodnota vpravo.", "Hodnota vpravo je väčšia než hodnota vľavo.", "Obe hodnoty sú rovnaké.", "Nie je možné jednoznačne určiť."], 2, "15 % z 240 = 0,15 × 240 = 36; 12 % z 300 = 0,12 × 300 = 36. Obe hodnoty sú rovnaké."),
        ("JLFUK_VSP_26", "VŠP – Analytický (porovnávanie)", "Porovnajte hodnoty vľavo a vpravo, ak 0 < x < 1.\nVľavo: x³   |   Vpravo: x²", ["Hodnota vľavo je väčšia než hodnota vpravo.", "Hodnota vpravo je väčšia než hodnota vľavo.", "Obe hodnoty sú rovnaké.", "Nie je možné jednoznačne určiť."], 1, "Pre číslo medzi 0 a 1 vyššia mocnina hodnotu zmenšuje (napr. 0,5³ = 0,125 < 0,5² = 0,25), takže x² vpravo je vždy väčšie."),
        ("JLFUK_VSP_27", "VŠP – Analytický (postačujúce tvrdenia)", "Chceme zistiť presný vek Petra (kladné celé číslo). Máme dve tvrdenia:\n(I) Peter je o 4 roky starší ako jeho sestra.\n(II) Súčet vekov Petra a jeho sestry je 28 rokov.\nKtoré tvrdenia postačujú na zodpovedanie otázky?", ["Postačuje samotné tvrdenie (I), samotné (II) nepostačuje.", "Postačuje samotné tvrdenie (II), samotné (I) nepostačuje.", "Na odpoveď postačujú obe tvrdenia dohromady, žiadne z nich samostatne nepostačuje.", "Obe tvrdenia dohromady nepostačujú."], 2, "Z (I): P = S + 4; z (II): P + S = 28. Až sústava oboch rovníc dáva jednoznačne P = 16, S = 12."),
        ("JLFUK_VSP_28", "VŠP – Analytický (postačujúce tvrdenia)", "Chceme určiť, či je celé číslo k párne.\n(I) Číslo k + 3 je nepárne.\n(II) Číslo 2k je párne.\nKtoré tvrdenia postačujú?", ["Postačuje samotné tvrdenie (I), samotné (II) nepostačuje.", "Postačuje samotné tvrdenie (II), samotné (I) nepostačuje.", "Postačujú iba obe tvrdenia spolu.", "Každé tvrdenie postačuje samostatne."], 0, "Ak je k + 3 nepárne a 3 je nepárne, k musí byť párne — (I) samo stačí. Naopak 2k je párne pre každé celé číslo k (párne aj nepárne), takže (II) nepostačuje."),
        ("JLFUK_VSP_29", "VŠP – Analytický (logická tabuľka)", "Štyria lekári (Jana, Marek, Peter, Zuzana) majú ambulancie na 1. až 4. poschodí, každý na inom a každý s inou špecializáciou (kardiológia, chirurgia, neurológia, pediatria):\n- Peter ordinuje na 4. poschodí.\n- Neurológ ordinuje na 2. poschodí.\n- Jana ordinuje o jedno poschodie vyššie než kardiológ.\n- Marek nie je kardiológ ani pediater.\n- Chirurg nie je na 4. poschodí a Zuzana nie je pediatrička.\nKto má ambulanciu na 3. poschodí a s akou špecializáciou?", ["Jana – neurológia", "Marek – chirurgia", "Zuzana – chirurgia", "Marek – neurológia"], 1, "Jediné riešenie: 1. Zuzana (kardiológia), 2. Jana (neurológia, o 1 vyššie než kardiológ), 3. Marek (chirurgia), 4. Peter (pediatria)."),
        ("JLFUK_VSP_30", "VŠP – Analytický (podmienky)", "Na poličke je vedľa seba zľava doprava (pozície 1 až 5) päť kníh A, B, C, D, E:\n- C je na pozícii 2 a A na pozícii 5.\n- B stojí niekde naľavo od C.\n- D a E stoja bezprostredne vedľa seba, pričom E je naľavo od D.\nKtorá kniha stojí na 4. pozícii?", ["B", "C", "D", "E"], 2, "Pozícia 2 = C, pozícia 5 = A. Pre B naľavo od C zostáva len pozícia 1 = B. Na pozície 3 a 4 idú E a D (v poradí E, D), teda na 4. pozícii je kniha D."),
    ]

    verify_science_and_vsp_math()

    bio_qs, bio_exps = zip(*(q_item("Biology", *item) for item in raw))
    chem_qs, chem_exps = zip(*(q_item("Chemistry", *item) for item in chem_raw))
    vsp_qs, vsp_exps = zip(*(q_item("VSP", *item) for item in vsp_raw))

    (OUT_DIR / "JLFUK_OtazkyBio.json").write_text(json.dumps(list(bio_qs), ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT_DIR / "JLFUK_OtazkyChem.json").write_text(json.dumps(list(chem_qs), ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT_DIR / "JLFUK_OtazkyVSP.json").write_text(json.dumps(list(vsp_qs), ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT_DIR / "JLFUK_explanations.json").write_text(
        json.dumps(list(bio_exps) + list(chem_exps) + list(vsp_exps), ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Generated JLF UK banks: Bio={len(bio_qs)}, Chem={len(chem_qs)}, VSP={len(vsp_qs)}, Explanations={len(bio_exps)+len(chem_exps)+len(vsp_exps)}")


if __name__ == "__main__":
    build_bio()
