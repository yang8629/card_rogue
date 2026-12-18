// DECKSTRIKE · config.js：所有數值（說明文字從這些數字產生），和共用的小工具
'use strict';

const CFG = {
  ARENA: { w: 1600, h: 1000 },
  // 畫面（只影響怎麼畫，不影響計算）：tilt 斜著看的程度，地面的上下壓成幾倍（1 = 正上方往下看；學 Sephiria 的斜俯視）
  //   res：世界固定畫在這麼大的畫面上（像素感，跟 Godot 的 viewport 一樣；視窗比較寬／高就多看一點），再不平滑地放大到視窗；字另外用原本的解析度畫。worldPx：一個世界單位是幾個像素（地形一格 40 → 32×24 像素；跟 tilt 一起要讓一格是整數像素）
  // MAP：房間的格子。tile 每格多大；bite／bump 房型邊緣咬掉、凸出的機會；passKinds 通路形狀抽到的比重（terrain.js PASS_SHAPES）；passStyles 通路的樣子（畫面查 PASS_LOOK）
  MAP: { tile: 40, bite: 0.22, bump: 0.14, passKinds: { corridor: 2, breach: 2, cave: 2, snake: 2, twin: 1.5, funnel: 1.5 }, passStyles: ['arcade', 'rubble'] },
  // 寶石（步驟 3）：每顆的數字 per（同種疊加；每顆約等於角色強 8%，docs/平衡.md「寶石的數值」）
  //   str 每一下 +幾、hp 血量上限、def 防禦（受傷 ×100/(100+防禦)）、armor 開打護甲、speed 移動速度（speedMax 全部加起來最多）、dash／rmbcd 急速（冷卻 ×100/(100+急速)）
  //   regen 回氣（打中自己右鍵冷卻少幾秒）、revive 救人快幾成、guard 附近隊友防禦（giftR 內）、charge 充能（打中時 giftR 內隊友右鍵冷卻少幾秒）；elite 精英給幾顆
  GEM: { per: { str: 1, hp: 10, def: 8, armor: 10, speed: 0.05, dash: 10, rmbcd: 10, regen: 1.4, revive: 0.25, guard: 8, charge: 1.8 }, speedMax: 0.3, elite: 3,
    // 合成（步驟 4，融合時接縫兩邊兩顆）：同一類 same 倍、不同類兩顆照留再多一個新效果（js/gems.js GEM_COMBO；同名只算一次）
    same: 1.2,
    combo: { dashInv: 0.4, rmbDash: 0.5, passArmor: 8, passCd: 2, rmbHurtCd: 1, rmbHurtEvery: 1, downArmor: 20, rmbStrMax: 3, mateDownStr: 2 } },
  VIEW: { tilt: 0.75, res: [960, 600], worldPx: 0.8, numMerge: 0.12, linkBig: 3, fusePrev: { lead: 0.4, tail: 1.2, toss: 170, gap: 46, dummies: 8 } },   // numMerge：同一隻怪幾秒內挨的好幾下合成一個數字（黃的一組同一下打中）；linkBig：一招接到第幾張多一聲；fusePrev：融合台的出招動畫（出手前等幾秒、打完停幾秒、瓶子丟多遠、木樁至少隔多遠、最多幾根）
  // 練習木樁（起點房間）：r 打中範圍、hp 打到 0 原地補滿、at 放在房間的哪（房間座標，挑最近站得下的地方）、win 每秒傷害看最近幾秒、every 幾秒更新一次、back 控制結束彈回原位的速度
  DUMMY: { r: 16, hp: 1000, at: [560, 330], win: 5, every: 0.25, back: 900 },
  PILLARS: [[380, 300], [1220, 300], [380, 700], [1220, 700]],   // 王房大柱的位置 [x, y]（房間座標）：擋人、擋子彈
  SMASH: { bossRec: 1 },   // 王的衝撞撞碎障礙物：收招段多幾秒（破綻）
  NET: { rate: 1 / 30, prefix: 'bossdump-proto-v3-', codeChars: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', codeLen: 4 },
  MAX_PLAYERS: 4,
  // 模擬固定每步 step 秒（每台電腦畫面快慢不同，算出來要一樣）；一幀最多補 maxLag 秒；
  //   分頁在背景時瀏覽器會停掉 requestAnimationFrame，改成每 bgEvery 秒推一次（跟送快照一樣快）、最多補 bgLag 秒（房主切走，隊友的世界不能停）
  SIM: { step: 1 / 60, maxLag: 0.25, bgEvery: 1 / 30, bgLag: 2 },
  COLORS: ['#4fd1ff', '#ffa94d', '#8cf06a', '#ff6bd6'],
  PLAYER: { r: 16, hitInv: 0.5, dash: { speed: 820, time: 0.17, cd: 2, inv: 0.26 }, actSlow: 0.35, buffer: 0.3 },   // buffer：太早按的左鍵／右鍵／衝刺先記住，這麼多秒內能出就出
  // 共用狀態
  STATUS: {
    str: { per: 3, dur: 10 },        // 力量：每層每一下 +3 傷害；每次拿到的層數各自持續 10 秒（不設上限；再拿到不會讓舊的重新計時）
    armor: { max: 60 },              // 護甲：先扣護甲，最多 60
    vuln: { mul: 1.5 },              // 易傷：受到的傷害 ×1.5
    weak: { mul: 0.75 },             // 虛弱：打人的傷害 ×0.75
    poison: { every: 1 },            // 中毒：每秒扣「層數」的血，然後層數 -1（殺戮尖塔的毒）
    chill: { slow: 0.12, max: 5, freeze: 2, keep: 4 },
    shock: { share: 0.4, r: 120 },   // 帶電：受到的傷害 40% 分給身邊 120 內也帶電的怪（原本那隻照扣）；牌上的 shock＝帶電幾秒   // 冰冷：每層走路慢 12%，疊到 5 層凍住 2 秒（凍完歸零）；keep 秒沒再被冰到就退掉；王不會凍住、只會變慢
  },
  HIT: { unit: 15, boss: { big: 2, rain: 1.6, spike: 1.5, shot: 1 } },   // 王打人分格：一格 unit，每招幾格（bossHit 取整數、捨去）
  CRIT: { mul: 1.5, perOpen: 1 },   // 爆擊：怪在破綻中（gapOf）被打到那一下的倍率，乘在最後；perOpen：一個破綻每人爆幾下
  REVIVE: { r: 70, time: 2.2, hp: 0.4, inv: 1.5 },
  HP_N: [1, 1.5, 3, 4],              // 小怪、精英的血照全隊人數乘幾倍（1～4 人；王的在 BOSSES 的 hp）。三、四人會互相救，跳得比較多
  // 房間裡的蟲：點數 budget＋budgetPer×深度，人越多隻數越多（每多一人 ×perPlayer）；場上最多 perHead×人數 隻，少於就每 gap／人數 秒補一隻（每個人身邊一直有怪）
  WAVES: { perPlayer: 1.5, budget: 6, budgetPer: 2.2, perHead: 3, gap: 0.4, hpPerDepth: 0.12 },
  // 王的招照人數（n＝隊伍人數，單人跟以前一樣）：蟲母連撲 n 次、撲之間收招 pounceGap 秒；橫掃、甩尾的半徑和出招距離每多一人 +rPer；
  //   生蟲隻數 ×(1＋broodPer×(n−1))、能生的上限每多一人 +capPer；連續衝撞至少 chargeMin 次；鑽地第 1 階段最多 burrowMax 次（第 2 階段再 +1）
  BOSS_N: { pounceGap: 0.3, rPer: 40, broodPer: 0.5, capPer: 4, chargeMin: 3, burrowMax: 3 },
  // 牌（cards.js）：牌組最少幾張（刪牌不能低於這個）、看得到後面幾張、停手幾秒回到第一張
  DECK: { min: 2, preview: 1, reset: 1.5, growMax: 3, variant: 0.075 },   // growMax：增生（遺物）一間房最多多幾張；variant：獎勵、商店的牌抽完兩端顏色後，再出少見變化（白端：END_VARIANTS）的機會
  // 招式牌＋強化牌（js/cards.js BOOSTS、eatOf）：chars 哪些角色用這個玩法（空＝全部照舊）；moves 左鍵排幾張招式（CHARS.moves 可以另外寫）；cells 強化格幾格（左右鍵排共用）；eat 一招最多吃幾張、eatRmb 右鍵加上右鍵升級最多幾張；rmbEnd 右鍵卡右邊的顏色
  //   again 再一次的每一下是幾成傷害、quakeT 裂地幾秒後炸；gap 沒接上的下一招前多停、lapEnd 一輪打完停多久；pullT 吸引在準備動作的幾成時間內吸完
  //   flyV 擊飛的速度、flyStun 飛出去時暈多久、slamStun 撞到時兩邊暈多久
  //   rmbMul：照角色的右鍵傷害倍率，沒寫的 ×1（掘墓人單人量到右鍵只佔傷害 8%，右鍵流排不出來；守墓騎士本來就佔 30%）
  //   burst：掘墓人以外的右鍵，右鍵結束的地方（衝完、撞完、跳完、滾完；引爆、祈禱在自己腳下）照右鍵排的強化炸：r 範圍、dmg 每種右鍵一下多少（再一次、裂地、擊飛照它算）；沒寫的右鍵（鏟起）不炸
  //   est：deckLap 估強化值多少（變大每 +100% 範圍當多打 60%、吸引每 100 當多打 40%、擊飛撞到兩隻當 1.5 倍；只拿來比排法）
  //   右鍵（sim.js rmbSmash）：landR 落地打一圈的基本半徑（變大、裂地照它放大）、hop 再一次每次彈起多久、rmbFly 有擊飛時拋的力道倍率、landPullT 落地吸引幾秒吸完、flipT／flipCd 撬翻王停多久、幾秒一次
  BOOST: { chars: ['digger', 'guard', 'great', 'medic', 'alch', 'blade', 'gunner'], moves: 4, cells: 3, eat: 3, eatRmb: 6, rmbEnd: 'R', again: 0.5, rmbMul: { digger: 2 }, quakeT: 0.4, gap: 0.25, lapEnd: 0.3, pullT: 0.8, flyV: 900, flyStun: 0.4, slamStun: 0.6, landR: 35, hop: 0.25, rmbFly: 1.4, landPullT: 0.15, flipT: 1, flipCd: 8, est: { big: 0.6, pull: 0.004, fly: 1.5 },
    burst: { r: 60, dmg: { dashslash: 26, ram: 20, leap: 24, roll: 20, repair: 16, detonate: 20 } } },
  // 一招裡的接縫（sim.js 的 combo）：紅＝下一下準備動作 ×redWind、打不到前一下打中的怪就往牠踏，最多 redStep
  LINK: { redWind: 0.5, redStep: 80 },
  // 打完一輪（真的打到最後一張）照最後一張右頭給：紅＝這間房喘的時間 −red（最多 redMax 層）；藍＝衝刺冷卻立刻 −blue 秒；黃＝下一次黃的一組每張 +yellow 傷害（最多 yellowMax 層，用掉歸零）
  LAP: { red: 0.05, redMax: 3, blue: 0.5, yellow: 2, yellowMax: 3 },
  // 連擊（特性）：chainMax 最多存幾層、chainDmg 用掉時每層加幾點傷害
  // 光球：一刀最多掉 orbMax 顆；orbPick 內撿到回 orbHeal（滿血撿不起來）；orbLife 秒消失；一間最多 orbCap 顆
  // 給隊友（接力、隊友防禦寶石、充能寶石）：giftR 給多遠內的隊友（連擊一次給 1 層）
  // 蓄爆 primeMax 最多存幾層、primePer 每層讓下一次右鍵引爆每層毒多幾點；上甲 plateArm 打中給幾點護甲；甲擊 slamMul 每點護甲變成幾點傷害
  // 特性的數字：spin 轉一圈（半徑、傷害倍率、打中後幾秒）；fly 飛出去（距離、寬、傷害倍率、速度）；
  //   back 迴旋鏢回來（幾秒後）；fan3 千刃的張角；twice 多打一次（幾秒後、傷害倍率）；
  //   parry 格擋（出手時無敵幾秒）；kb／kbStun 擊退的力道、小怪暈幾秒；stun 暈的秒數；vuln 上幾秒易傷；big 收尾的範圍倍率
  CARD: {
    loadMax: 3, loadPer: 0.25,   // 蓄右鍵最多幾層、每層右鍵的距離範圍 +幾成
    nockMax: 5, volleySpread: 0.14, volleyHit: 0.5, zoneLife: 4, zoneCut: 0.6, zoneWeak: 0.5,   // 搭箭最多幾支、齊射每支箭散開幾度、打一隻時多的每支箭算幾支（電腦估牌組用）；聖域留幾秒、站在裡面受傷 ×幾、怪在裡面虛弱
    // 放掉弱化（特性）：放電跳多遠；擴散傳多遠；碎冰噴多遠、每層多痛（凍住算滿層）
    dischargeR: 160, spreadR: 110, shatterR: 90, shatterPer: 8,
    swingStep: 8,   // 掄擊：鏟子上的怪每 8 半徑算一級（招式代號 #級數），範圍多 2 倍半徑
    pitR: 34, pitLife: 5, pitMax: 3, buryT: 3, buryV: 150, pitSlow: 0.5,   // 坑：半徑、留幾秒、每人最多幾個；被推進去（速度超過 buryV）埋幾秒；王走過去速度 ×幾
    chainMax: 5, chainDmg: 8, orbMax: 2, orbHeal: 4, orbLife: 8, orbPick: 26, orbCap: 24, giftR: 300, primeMax: 5, primePer: 1, plateArm: 8, slamMul: 1, spinR: 95, spinDmg: 0.6, spinAt: 0.1, flyLen: 300, flyW: 22, flyDmg: 0.7, flySpeed: 1000, backAt: 0.42, fan3: 0.35,
    twiceAt: 0.14, twiceDmg: 0.6, parry: 0.3, kb: 200, kbStun: 0.35, stun: 0.9, vuln: 3, big: 2, heavyMul: 2, slamT: 0.6, slamV: 80, stoneR: 26, stoneLife: 6, stoneMax: 2,   // heavyMul：重箭（一招最後一下）傷害倍率
    // 出招方式（牌本身的，融合跟著主牌）：hold 蓄力最久幾秒、蓄滿傷害多幾倍、範圍多幾倍；tri 三段的第二、三下在第幾秒、傷害倍率（第三下重擊）；
    //   lunge 突進衝多遠；stance 架勢擺多久、被打到反擊的傷害倍率；fuse 埋設落地後幾秒炸
    holdT: 1.0, holdMul: 1, holdRange: 0.35, triAt: [0.11, 0.24], triDmg: [0.8, 1.6], lunge: 170, stance: 0.8, counterMul: 2.2, fuse: 0.7,
    // 代價（特性，不扣血）：cost 有代價的牌傷害倍率；stiff 硬直多停幾秒；expose 空門幾秒、被打多扣幾倍；purgeMul 清空的傷害倍率
    //   lead 先手（一招第一下）動作時間倍率；pull 拉近的力道；stunPart 斬彈：砍掉子彈
    cost: 1.5, stiff: 0.45, expose: 2, exposeMul: 1.5, purgeMul: 1.7, lead: 0.5, pull: 190,
  },
  // 地圖（floor.js）：每層有哪些房間各幾間（另外有起點、王房、一間密室）；depthPer：每下一層，蟲的強度算深幾間
  FLOOR: { rooms: { fight: 4, elite: 1, chest: 1, fusion: 1, rest: 1, shop: 1 }, depthPer: 5 },
  FLOORS: [{ boss: 'mother', elites: ['lich', 'butcher'] }, { boss: 'worm', elites: ['brood', 'horn'] }],
  // 一局：offer 拿牌、拿寶石幾選一、relicOffer 遺物幾選一（密室；bossRelicOffer 王）；gold 打完房間每人拿多少金幣；price 商店價錢（sell 賣寶石拿多少，賣掉的放進全隊搶照 gem 賣）；shopGems 商店每人幾顆寶石；
  //   upg 強化：每次基礎傷害 +per、每段最多 max 次；secret 密室抽哪種獎勵的機率；
  //   restHeal 休息回幾成血；floorHeal 往下一層時每人回幾成血（倒地的也站起來）；clearRevive 清完房間倒地的人站起來時的血；doorWait 精英／王房把全隊拉進來、往下一層的倒數；soloWait 一個人玩跳洞的倒數；clearWait 最後一隻死掉後多久算清完；endWait 整局結束多久跳結算；intro 進戰鬥房幾秒後出怪；
  //   hall 門外走道多長（一層是連起來的地圖）；door 門的寬度；objR 離房間中間的東西多近能按 E；crackR 離裂牆多近揮刀能打開
  //   xp 經驗：全隊一條，打死房間的怪拿那隻的點數（ENEMY_COST，照人數攤）；升第 n 級要 base＋grow×(n−1)，每升一級每人三選一（選長哪裡：牌、寶石、強化、右鍵升級）
  RUN: {
    offer: 3, relicOffer: 2, bossRelicOffer: 3, gold: { fight: 10, elite: 18, boss: 30 }, price: { card: 25, remove: 30, potion: 20, relic: 45, gem: 35, upg: 40, dye: 30, sell: 17 }, shopCards: 3, shopGems: 2, shopPotions: 2, shopRelics: 2,
    upg: { per: 0.3, max: 2 }, secret: { relic: 0.4, gem: 0.2, upg: 0.2, card: 0.2 },
    potion: { start: 2, max: 3, heal: 0.4 },   // 紅水瓶：開局幾瓶、最多帶幾瓶、一瓶回最大血量的幾成（按 Q）
    xp: { base: 18, grow: 2 },
    // 招式牌＋強化牌名單裡的角色（floor.js）：moveEvery 每幾級給招式（其他級給強化）；shopBoosts／shopMoves 商店每人幾張；price 價錢；sell 賣強化 1／2／3 級；secret 密室（gem、upg 的那間給強化）
    boost: { moveEvery: 3, offer: 3, shopBoosts: 3, shopMoves: 1, price: { boost: 25, move: 25, dye: 20 }, sell: [12, 24, 48] },
    restHeal: 0.5, floorHeal: 0.5, clearRevive: 0.3, doorWait: 2.5, soloWait: 0.4, clearWait: 0.6, endWait: 1.2, intro: 1.2, hall: 240, objR: 110, crackR: 150,
  },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// angTo(a, b) = 從 a 看向 b 的角度
const angTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
// angDiff(a, b) = 從角度 a 轉到 b 要轉多少（-π～π）
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
// 每幀的衰減照時間算，不跟著幀率變
const decay = (perSec, dt) => Math.pow(perSec, dt);
