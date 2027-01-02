// DECKSTRIKE · config.js：所有數值（說明文字從這些數字產生），和共用的小工具
'use strict';

const CFG = {
  ARENA: { w: 1600, h: 1000 },
  // 畫面（只影響怎麼畫，不影響計算）：tilt 斜著看的程度，地面的上下壓成幾倍（1 = 正上方往下看；學 Sephiria 的斜俯視）
  //   res：世界固定畫在這麼大的畫面上（像素感，跟 Godot 的 viewport 一樣；視窗比較寬／高就多看一點），再不平滑地放大到視窗；字另外用原本的解析度畫。worldPx：一個世界單位是幾個像素（地形一格 40 → 32×24 像素；跟 tilt 一起要讓一格是整數像素）
  // MAP：房間的格子。tile 每格多大；bite／bump 房型邊緣咬掉、凸出的機會；passKinds 通路形狀抽到的比重（terrain.js PASS_SHAPES）；passStyles 通路的樣子（畫面查 PASS_LOOK）
  MAP: { tile: 40, bite: 0.22, bump: 0.14, passKinds: { corridor: 2, breach: 2, cave: 2, snake: 2, twin: 1.5, funnel: 1.5 }, passStyles: ['arcade', 'rubble'] },
  VIEW: { tilt: 0.75, res: [960, 600], worldPx: 0.8, numMerge: 0.12 },   // numMerge：同一隻怪幾秒內挨的好幾下合成一個數字
  // 練習木樁（起點房間）：r 打中範圍、hp 打到 0 原地補滿、at 放在房間的哪（房間座標，挑最近站得下的地方）、win 每秒傷害看最近幾秒、every 幾秒更新一次、back 控制結束彈回原位的速度
  DUMMY: { r: 16, hp: 1000, at: [560, 330], win: 5, every: 0.25, back: 900 },
  // 訓練場（train.js）：cap 強化格、sets 假人擺法（離房間中間多遠）、walkR／walkT 會走動時繞多大的圈、幾秒一圈
  TRAIN: { cap: 99, melee: { every: 2, wind: 0.6, r: 70, arc: 1.8, dmg: 10 }, shot: { every: 2.5, wind: 0.5, speed: 260, dmg: 8 }, hitT: 0.18, lock: 0.7, sets: { one: [[0, 0]], three: [[-90, 0], [0, 0], [90, 0]], five: [[0, 0], [-55, -20], [55, -20], [-32, 45], [32, 45]] }, walkR: 90, walkT: 8 },
  PILLARS: [[380, 300], [1220, 300], [380, 700], [1220, 700]],   // 王房大柱的位置 [x, y]（房間座標）：擋人、擋子彈
  SMASH: { bossRec: 1 },   // 王的衝撞撞碎障礙物：收招段多幾秒（破綻）
  NET: { rate: 1 / 30, prefix: 'bossdump-proto-v3-', codeChars: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', codeLen: 4, silent: 3, gone: 10, joinWait: 8, retry: 1 },   // 隊友幾秒收不到房主的東西：silent 寫「房主沒有回應」、gone 寫「房主離開了」；joinWait 加入等幾秒算失敗、retry 隔幾秒自動再試一次
  MAX_PLAYERS: 4,
  // 模擬固定每步 step 秒（每台電腦畫面快慢不同，算出來要一樣）；一幀最多補 maxLag 秒；
  //   分頁在背景時瀏覽器會停掉 requestAnimationFrame，改成每 bgEvery 秒推一次（跟送快照一樣快）、最多補 bgLag 秒（房主切走，隊友的世界不能停）
  SIM: { step: 1 / 60, maxLag: 0.25, bgEvery: 1 / 30, bgLag: 2 },
  COLORS: ['#4fd1ff', '#ffa94d', '#8cf06a', '#ff6bd6'],
  PLAYER: { r: 16, hitInv: 0.5, dash: { speed: 820, time: 0.17, cd: 3, inv: 0.26 }, actSlow: 0.35, buffer: 0.3 },   // buffer：太早按的左鍵／右鍵／衝刺先記住，這麼多秒內能出就出
  // 共用狀態
  STATUS: {
    str: { per: 3, dur: 10 },        // 力量：每層每一下 +3 傷害；每次拿到的層數各自持續 10 秒（不設上限；再拿到不會讓舊的重新計時）
    armor: { max: 60 },              // 護甲：先扣護甲，最多 60
    vuln: { mul: 1.5 },              // 易傷：受到的傷害 ×1.5
    weak: { mul: 0.85 },             // 虛弱：打人的傷害 ×0.85
    poison: { every: 1 },            // 中毒：每秒扣「層數」的血，然後層數 -1（殺戮尖塔的毒）
    chill: { slow: 0.12, max: 5, freeze: 2, keep: 4 },
    shock: { share: 0.4, r: 120 },   // 帶電：受到的傷害 40% 分給身邊 120 內也帶電的怪（原本那隻照扣）；牌上的 shock＝帶電幾秒   // 冰冷：每層走路慢 12%，疊到 5 層凍住 2 秒（凍完歸零）；keep 秒沒再被冰到就退掉；王不會凍住、只會變慢
  },
  //   mul：打人再乘幾倍（hurtPlayer 照是誰打的查 hurtMulOf）：兩隻王各一個、第 1／2 層的小怪（foe）和精英（elite）；eliteN、bossN：精英、王再照全隊人數（1～4 人）乘幾倍——一隻要分給更多人打，每個人挨到的才不會變少（精英生的小怪不算）
  HIT: { unit: 15, boss: { big: 2, rain: 1.6, spike: 1.5, shot: 1 }, mul: { mother: 1.15, queen: 1.3, worm: 0.9, golem: 0.9, king: 0.7, priest: 1.25, foe1: 1.1, elite1: 1.15, foe2: 1.0, elite2: 1.15, foe3: 1.15, elite3: 1.25 }, eliteN: [1, 1.4, 1.7, 2], bossN: [1, 1.22, 1.3, 1.62], more: { king: [1, 1, 1, 1.3] } },   // more：哪隻王再照人數多乘；王打人分格：一格 unit，每招幾格（bossHit 取整數、捨去）
  CRIT: { mul: 1.25, stunMin: 0.3 },   // 爆擊：怪在破綻中（gapOf）每一下的倍率，乘在最後；stunMin：一開始就暈不到這麼久的不算破綻（斬每下暈 0.15 秒，會一直閃）
  STUN: { foe: 1.2 },   // 招式寫的暈幾秒，打在小怪、精英身上除以它（說明 stunT 寫除完的；凍住、埋進坑、鏟在鏟子上不算）
  // 王的暈條（sim.js bossDaze）：打中王漲多少看牌的 dz、收尾 fin（[2 招, 3 招以上]）、雙色再砸 duo、右鍵 CHARS.rmb.dz；again 再一次多的那下算幾成
  //   unite 爆殼（sim.js finUnite）：王倒著時兩個人的收尾都打中，兩下加起來的幾成再打一次
  //   滿 first × n[人數－1] 倒下 down 秒，之後每次 ×grow
  DAZE: { first: 1000, n: [1, 1.8, 2.6, 3.4], grow: 1.5, down: 2.5, fin: [120, 200], duo: 40, again: 0.5, unite: 1 },
  // 站穩（只有精英，sim.js stagger）：被玩家弄暈一次後，暈的時間＋keep 秒內不會再暈，擊退力道 ×kb；短於 min 秒的暈對精英不算；show：擋掉多大力的擊退記號才閃（斬的 45 這種小推不閃）
  // 甲：第 from 層（0 起算）以後的怪、所有精英出來時帶著血量 part 的甲。有甲時暈不了、推不動、拉不動，傷害先扣甲；會暈、會推的招打甲 ×breakMul；打破暈 stun 秒，不會再長回來
  ARMOR: { from: 1, part: 0.4, breakMul: 2, stun: 2 },
  // 怪的走位：lead 瞄玩家幾秒後會走到的地方；ring 近戰小怪先站到離身體多遠再貼上去、ringT 繞太久就直接上；
  //   hop 玩家蓄力或下一張出手 ≥ slow 秒時，near 內的近戰小怪有 odds 的機率往後跳 dist（花 t 秒）
  AI: { lead: 0.4, same: 3, ring: 40, ringT: 4, hop: { slow: 0.45, near: 120, odds: 0.5, dist: 60, t: 0.25 } },
  ACID: { every: 0.5 },   // 地上的酸每幾秒痛一次
  FIRM: { keep: 3, kb: 0.25, min: 0.2, show: 100 },
  REVIVE: { r: 70, time: 2.2, hp: 0.4, inv: 1.5 },
  HP_N: [1, 2, 4, 6],                // 精英的血照全隊人數乘幾倍（1～4 人；王的在 BOSSES 的 hp）。三、四人會互相救，跳得比較多
  ELITE_WAIT: [1, 1.15, 1.3, 1.4],   // 精英出招之間等的時間（enemies.js WAIT_KEYS）照全隊人數除以幾；預兆多久不變，才躲得掉
  HP_MOB: [1, 1.5, 2.4, 3.5],        // 小怪的血照全隊人數乘幾倍：隻數（WAVES.count）已經照人數變多，兩個會乘在一起，所以比精英低
  // 房間裡的蟲：點數 budget＋budgetPer×深度（離起點 twoAt 間以上至少兩組），人越多隻數越多（照人數查 count，乘在隻數上）；場上最多 field 隻（照人數查），少於就每 gap／人數 秒補一隻（每個人身邊一直有怪）
  WAVES: { hp: 2, count: [1, 2.5, 4, 5], budget: 6, budgetPer: 2.2, twoAt: 3, field: [5, 10, 15, 17], gap: 0.4, hpPerDepth: 0.12 },
  // 王的招照人數（n＝隊伍人數，單人跟以前一樣）：蟲母連撲 n 次、撲之間收招 pounceGap 秒；橫掃、甩尾的半徑和出招距離每多一人 +rPer；
  //   生蟲隻數 ×(1＋broodPer×(n−1))、能生的上限每多一人 +capPer；連續衝撞至少 chargeMin 次；鑽地第 1 階段最多 burrowMax 次（第 2 階段再 +1）
  BOSS_N: { pounceGap: 0.3, rPer: 40, broodPer: 0.5, capPer: 4, chargeMin: 3, burrowMax: 3 },
  // 牌（cards.js）：看得到後面幾張
  DECK: { preview: 1 },
  // 招式牌＋強化牌（js/cards.js BOOSTS、eatOf）：cells 強化格幾格（左右鍵排共用）；eat 一招最多吃幾張、eatRmb 右鍵加上右鍵升級最多幾張
  //   again 再一次的每一下是幾成傷害、quakeT 裂地幾秒後炸；gap 換色前多停幾秒（一輪打完停 FINISH.lap）；pullT 吸引在準備動作的幾成時間內吸完
  //   flyV 擊飛的速度、flyStun 飛出去時暈多久、slamStun 撞到時兩邊暈多久
  //   rmbMul：照角色的右鍵傷害倍率，沒寫的 ×1（掘墓人單人量到右鍵只佔傷害 8%，右鍵流排不出來；守墓騎士本來就佔 30%）
  //   burst：掘墓人以外的右鍵，右鍵結束的地方（衝完、撞完、跳完、滾完；祈禱在自己腳下）照右鍵排的強化炸：r 範圍、dmg 每種右鍵一下多少（再一次、裂地、擊飛照它算）；沒寫的右鍵（鏟起、引爆）不走這個
  //   est：deckLap 估強化值多少（變大每 +100% 範圍當多打 60%、吸引每 100 當多打 40%、擊飛撞到兩隻當 1.5 倍；只拿來比排法）
  //   右鍵（sim.js rmbSmash）：landR 落地打一圈的基本半徑（變大、裂地照它放大）、hop 再一次每次彈起多久、rmbFly 有擊飛時拋的力道倍率、landPullT 落地吸引幾秒吸完
  //   pop：祕術師的右鍵強化照這次引爆打的傷害算（sim.js popAll）：v 每級的數字跟別的角色不一樣的、again 再一次每次幾成、hop 每次隔幾秒、quakeT 裂地幾秒後炸
  BOOST: { cells: 3, eat: 3, eatRmb: 6, again: 0.5, rmbMul: { digger: 2, gunner: 1.4 }, quakeT: 0.4, gap: 0.25, pullT: 0.8, flyV: 900, flyStun: 0.4, slamStun: 0.6, landR: 35, hop: 0.25, rmbFly: 1.4, landPullT: 0.15, est: { big: 0.6, pull: 0.004, fly: 1.5, exec: 0.3, drain: 0.02, trip: 0.2 },
    burst: { r: 60, dmg: { dashslash: 26, ram: 20, leap: 45, roll: 20, repair: 16 } }, pop: { v: { quake: [0.4, 0.65, 1] }, again: 0.4, hop: 0.12, quakeT: 0.5 } },
  // 同色連成一串、打完放收尾（js/finish.js）：min 幾張算一串；low 收尾傷害最少是自己基本牌的幾倍（收尾的比例每色一行，在 finish.js FIN_COLS 的 pct：這串每一下打中最痛那隻的傷害加總 × 它）
  //   dash／dashW 藍衝多遠、多寬；spinR 黃掃半徑；redR 紅砸的半徑（只打最近一隻）；front 最後一下沒打中怪時，打在身前多遠；near 要打的那隻死了，改打離那裡多近的一隻；aa 同名牌連著放：第 2 張多打一下（part 傷害）、第 3 張範圍 +big 又暈 stun 秒，最多算 max 張；finChar 只乘收尾的傷害；kit 每個角色收尾的招牌（finish.js FIN_KIT）：竊影者 shock 帶電幾秒、wave 刀光飛多遠、ret 跳回幾秒；葬劍士 hold 集氣最久幾秒、holdMul 滿了幾倍、leapR／leapStun 落地那圈、vuln；祕術師 hop 往後跳多遠、vortR 炸的那圈多大、vortD 往中心拉多遠、vortT 幾秒拉完；守墓騎士 pushKb、wallStun、parry 擋幾秒；遊俠 arrow／arrowW 箭多遠多粗、flip 往後翻多遠、chill；神官 hammerR、weak；掘墓人 spade／spadeR 重鏟、outKb；char 開著時的角色傷害倍率（取代下面 CHAR 的 dmg，沒寫的照舊）；lap 排尾接回排頭停幾秒（換色、基本牌照 BOOST.gap）；time 每種收尾的動作時間
  //   遺物用的：idle 頭尾相連停手幾秒就斷；thick 厚葬（幾種招以上才收尾、第二次隔幾秒、幾成）；seal 封棺（最多存幾個、放的間隔）；light 輕裝最多幾張招式；mate 合葬隔幾秒內
  FINISH: { passMax: 0.1, min: 2, low: 1, dash: 160, dashW: 30, spinR: 110, redR: 50, front: 60, near: 150, lap: 0.5, idle: 1, thick: { min: 4, at: 0.3, part: 0.6 }, seal: { max: 3, gap: 0.2 }, light: 3, mate: 2, aa: { max: 3, part: 0.2, big: 0.25, stun: 0.3, wind: 0.08, stop: [0.035, 0.09] }, kit: { shock: 5, wave: 160, ret: 0.14, hold: 1, holdMul: 1.6, leapR: 80, leapStun: 0.3, vuln: 3, hop: 160, vortR: 110, vortD: 60, vortT: 0.2, pushKb: 1200, wallStun: 1, parry: 0.3, parryMul: 1.5, armOut: 0.7, arrow: 320, arrowW: 16, flip: 130, chill: 2, hammerR: 62, weak: 3, spade: 75, spadeR: 60, outKb: 380 }, finChar: { digger: 0.8, gunner: 0.85 },
    // 雙色收尾（finish.js duoStart）：pct 第二個收尾＝前一串＋這一串打出來的幾成；前紅 at 秒後在 r 內再砸一記，part＝前一個收尾最痛那隻的幾成，feel 頓幀和震是紅收尾的幾成；前藍 t 秒衝到離牠 stop（最多 rush），遠程改往後跳 hop，掘墓人鏟上有怪時改衝向 carry 內最近的另一隻；前黃 t 秒把 pullR 內的怪拉近 pull；est 電腦排牌估前藍值收尾的幾成
    // 右鍵接上左鍵（一次右鍵帶一個收尾的顏色）：紅＝at 秒後在右鍵打中最近那隻身上砸 r 內，part＝那個收尾最痛那隻的幾成（祕術師是毒）；藍＝冷卻 ×cd（cdBy 這個角色不一樣）；黃＝範圍 +wide
    rmb: { part: 0.4, r: 60, at: 0.15, cd: 0.5, cdBy: { guard: 0.75 }, wide: 0.6 }, duo: { pct: 0.6, tri: 0.8, at: 0.15, r: 50, part: 0.4, feel: 0.7, t: 0.12, rush: 120, stop: 60, hop: 70, carry: 180, pullR: 150, pull: 70, est: 0.1 },
    time: { R: { hitAt: 0.14, cancel: 0.3, dur: 0.4, hitStop: 0.08 }, B: { hitAt: 0, cancel: 0.2, dur: 0.2, hitStop: 0.05 }, Y: { hitAt: 0.12, cancel: 0.28, dur: 0.38, hitStop: 0.05 } } },
  // 場外成長（meta.js）：cost 變強一級幾魂；up 每種最多幾級、每級加多少；xp 角色 2、3…10 級累計要幾經驗、maxLv 最高幾級；at 第幾級給什麼（relic 開局帶一個遺物、dash／trait／fin 新打法 alt.js、ultUp 大招變強、look／look2 換外觀…）；was 等級表重排之前比較早給的：那時候已經練到的人照舊有；
  //   soul 打完一間拿多少魂（王照第幾層；in 走進王房就給，輸了也有）、soulGrade 每一級數多幾成；grades 最高第幾級數；grade 各級數的數字：phase2 蟲母巨蟲剩幾成血進第二段、foe 怪和王的血、打人乘多少（照人數各一排，每排是級數 0～5）、heal 回血乘多少、twin 精英兩隻時各幾成血
  // 專屬大招（ult.js）：stop 打中的那一下停幾秒（單人整個世界、多人只有畫面和放的人）、back 多人的怪幾秒補回真的位置；train 訓練場放完幾秒再滿
  ULT: { stop: 0.12, back: 0.1, train: 3 },
  // 地窖（cellar.js）：cost 直接掀開幾魂；dodge 躲開一下之後幾秒內不再算；low 剩幾成血算「快死了」；遺物 egg（打死 n 隻孵一隻、蛋 born 秒、活 life 秒、每 every 秒咬一次、每秒基本牌 mul、最多 max 隻、走多快、站多近）、fang（n 根、隔多遠、隔幾秒、半徑）、crown 回幾成血、bell 無敵幾秒；
  //   強化 exec 剩幾成血以下、drainMax 一間最多回多少、trip（幾秒、精英和王打幾折）；room 每層多一間新房間的機會；賭桌 bet 押多少（金幣、幾成血）、mix 換幾次位置；late 猜中、燒完牌幾秒後三選一才跳出來（先演完）
  CELLAR: { cost: 150, dodge: 0.4, low: 0.2, egg: { n: 8, born: 0.55, life: 12, every: 1, mul: 0.5, max: 2, sp: 240, near: 34 }, fang: { n: 3, step: 40, gap: 0.06, r: 22 }, crown: 0.03, bell: 2, exec: 0.4, drainMax: 10, trip: { t: 2, big: 0.5 }, room: 0.5, bet: { gold: 30, blood: 0.2 }, mix: 5, late: 1.2 },
  META: { cost: 100, up: { hp: { max: 3, per: 0.1 }, dmg: { max: 3, per: 0.08 }, pot: { max: 1 } }, xp: [25, 65, 120, 190, 275, 370, 480, 600, 720], maxLv: 10, at: { start2: 2, dash: 3, pick4: 4, reroll: 4, ult: 5, boost: 6, up: 6, trait: 7, relic: 8, fin: 9, reroll2: 10, ultUp: 10, look: 5, look2: 10 }, was: { pick4: 2, reroll2: 9 },
    soul: { fight: 3, elite: 8, boss: [20, 25, 40], in: 5 }, soulGrade: 0.25, grades: 5, grade: { phase2: 0.65, foe: [[1, 1.1, 1.25, 1.4, 1.45, 1.5], [1, 1.15, 1.335, 1.52, 1.585, 1.65], [1, 1.28, 1.395, 1.51, 1.575, 1.64], [1, 1.33, 1.535, 1.74, 1.83, 1.92]], heal: 0.5, twin: 0.6 } },
  // 有代價的遺物第二批（relics.js）：blind 出招快幾倍；cup 打死一隻回幾血；stone 受傷、衝刺冷卻 ×幾；offer 傷害、血量上限 ×幾；candle 收尾跟上一次不同色、同色 ×幾；dice 一次給幾個
  RELIC: { blind: 1.25, cup: 2, stone: { hurt: 0.7, dash: 5 / 3 }, offer: { dmg: 1.25, hp: 0.7 }, candle: { diff: 1.4, same: 0.6 }, dice: 2 },
  // 角色倍率（chars.js charDmg）：dmg 左鍵牌的傷害、毒的層數、引爆每層的傷害（右鍵其他的傷害看 BOOST.rmbMul）；col 那個顏色的牌再乘多少（傷害、毒）；沒寫的 ×1。血量只寫在 chars.js
  CHAR: { blade: { dmg: 1.27, col: { R: 1.2, B: 1.32, Y: 0.93 } }, great: { dmg: 0.97, col: { R: 1.45, B: 1.4, Y: 1 } }, alch: { dmg: 0.72, col: { B: 1.15, Y: 1.35 } }, guard: { dmg: 0.66, col: { R: 1.5, B: 0.6, Y: 1.35 } }, gunner: { dmg: 1.26, col: { R: 0.7, B: 1.15, Y: 1.35 } }, medic: { dmg: 0.75, col: { R: 1, B: 0.88, Y: 0.74 } }, digger: { col: { R: 1.28, B: 1.38, Y: 1.95 } } },
  // 連擊（特性）：chainMax 最多存幾層、chainDmg 用掉時每層加幾點傷害
  // 光球：一刀最多掉 orbMax 顆、收尾 orbFin 顆；orbPick 內撿到回 orbHeal（滿血撿不起來）；orbLife 秒消失；一間最多 orbCap 顆
  // 給隊友（接力）：giftR 給多遠內的隊友（連擊一次給 1 層）
  // 蓄爆 primeMax 最多存幾層、primePer 每層讓下一次右鍵引爆每層毒多幾點；上甲 plateArm 打中給幾點護甲；甲擊 slamMul 每點護甲變成幾點傷害
  // 特性的數字：spin 轉一圈（半徑、傷害倍率、打中後幾秒）；fly 飛出去（距離、寬、傷害倍率、速度）；
  //   twice 多打一次（幾秒後、傷害倍率）；
  //   parry 格擋（出手時無敵幾秒）；kb／kbStun 擊退的力道、小怪暈幾秒；stun 暈的秒數；vuln 上幾秒易傷；big 收尾的範圍倍率
  CARD: {
    moveMul: 0.85,   // 有顏色的招式牌傷害和毒再乘多少（基本牌不乘）：不接收尾就比較弱
    loadMax: 3, loadPer: 0.25,   // 蓄右鍵最多幾層、每層右鍵的距離範圍 +幾成
    nockMax: 5, volleySpread: 0.14, volleyHit: 0.5, zoneLife: 4, zoneCut: 0.75, zoneWeak: 0.5,   // 搭箭最多幾支、齊射每支箭散開幾度、打一隻時多的每支箭算幾支（電腦估牌組用）；聖域留幾秒、站在裡面受傷 ×幾、怪在裡面虛弱
    // 放掉弱化（特性）：放電跳多遠；擴散傳多遠；碎冰噴多遠、每層多痛（凍住算滿層）
    dischargeR: 160, spreadR: 110, shatterR: 90, shatterPer: 8,
    swingStep: 8,   // 掄擊：鏟子上的怪每 8 半徑算一級（招式代號 #級數），範圍多 2 倍半徑
    pitR: 34, pitLife: 5, pitMax: 3, buryT: 3, buryV: 150, pitSlow: 0.5,   // 坑：半徑、留幾秒、每人最多幾個；被推進去（速度超過 buryV）埋幾秒；王走過去速度 ×幾
    chainMax: 5, chainDmg: 8, orbMax: 1, orbFin: 2, orbHeal: 1, orbLife: 8, orbPick: 26, orbCap: 24, giftR: 300, primeMax: 5, primePer: 1, plateArm: 8, slamMul: 1, spinR: 95, spinDmg: 0.6, spinAt: 0.1, flyLen: 300, flyW: 22, flyDmg: 0.7, flySpeed: 1000,
    twiceAt: 0.14, twiceDmg: 0.6, parry: 0.3, kb: 200, kbStun: 0.35, stun: 0.9, vuln: 3, big: 2, heavyMul: 2, slamT: 0.6, slamV: 80, stunRest: 1, stoneR: 26, stoneLife: 6, stoneMax: 2,   // heavyMul：重箭（一招最後一下）傷害倍率
    // 出招方式（牌本身的，融合跟著主牌）：hold 蓄力最久幾秒、蓄滿傷害多幾倍、範圍多幾倍；tri 三段的第二、三下在第幾秒、傷害倍率（第三下重擊）；
    //   lunge 突進衝多遠；stance 架勢擺多久、被打到反擊的傷害倍率；fuse 埋設落地後幾秒炸
    holdT: 1.0, holdMul: 1, holdRange: 0.35, triAt: [0.11, 0.24], triDmg: [0.8, 1.6], lunge: 170, stance: 0.8, counterMul: 2.2, fuse: 0.7,
    // 代價（特性，不扣血）：cost 有代價的牌傷害倍率；stiff 硬直多停幾秒；expose 空門幾秒、被打多扣幾倍；purgeMul 清空的傷害倍率
    //   lead 先手（一招第一下）動作時間倍率；pull 拉近的力道；stunPart 斬彈：砍掉子彈
    cost: 1.5, stiff: 0.45, expose: 2, exposeMul: 1.5, purgeMul: 1.7, lead: 0.5, pull: 190,
  },
  // 地圖（floor.js）：每層有哪些房間各幾間（另外有起點、王房、一間密室）；depthPer：每下一層，蟲的強度算深幾間
  FLOOR: { rooms: { fight: 4, elite: 1, chest: 1, cell: 1, rest: 1, shop: 1 }, depthPer: 5, eliteMin: [5, 1, 1] },   // rooms：每種房幾間（那一層要不一樣寫在 FLOORS 的 rooms）；eliteMin：每層的精英房離起點至少幾間（隔壁＝1）
  FLOORS: [{ boss: ['mother', 'queen'], elites: ['lich', 'butcher'] }, { boss: ['worm', 'golem'], elites: ['brood', 'horn', 'spike'] }, { boss: ['king', 'priest'], elites: ['general', 'casket'], rooms: { fight: 3 } }],
  // 一局：offer 拿招式幾選一、relicOffer 遺物幾選一（密室；bossRelicOffer 王）；gold 打完房間每人拿多少金幣；price 商店全隊貨架的價錢；shopPotions／shopRelics 全隊貨架幾樣（紅水瓶人多就跟人數一樣多）；
  //   secret 密室抽哪種獎勵的機率；
  //   restHeal 休息回幾成血；floorHeal 往下一層時每人回幾成血（倒地的也站起來）；clearRevive 清完房間倒地的人站起來時的血；doorWait 精英／王房把全隊拉進來、往下一層的倒數；soloWait 一個人玩跳洞的倒數；clearWait 最後一隻死掉後多久算清完；endWait 整局結束多久跳結算；intro 進戰鬥房幾秒後出怪；
  //   hall 門外走道多長（一層是連起來的地圖）；door 門的寬度；objR 離房間中間的東西多近能按 E；crackR 離裂牆多近揮刀能打開、crackW 箭、瓶子、被推的怪撞在裂縫左右多遠內算打到
  //   xp 經驗：全隊一條，打死房間的怪拿那隻的點數（ENEMY_COST，照人數攤）；升第 n 級要 base＋grow×(n−1)，每升一級每人三選一（boost.moveEvery）
  RUN: {
    offer: 3, relicOffer: 2, bossRelicOffer: 3, gold: { fight: 15, elite: 18, boss: 30 }, price: { potion: 20, relic: 45 }, shopPotions: 2, shopRelics: 2,
    secret: { relic: 0.4, boost: 0.4, card: 0.2 },
    potion: { start: 2, max: 3, heal: 0.25 },   // 紅水瓶：開局幾瓶、最多帶幾瓶、一瓶回最大血量的幾成（按 Q）
    xp: { base: 18, grow: 2 },
    // 招式牌＋強化牌（floor.js）：moveEvery 每幾級給招式（其他級給強化）；offer 強化幾選一；shopBoosts／shopMoves 商店每人幾張；price 價錢；sell 賣強化 1／2／3 級
    boost: { moveEvery: 3, offer: 3, shopBoosts: 3, shopMoves: 1, price: { boost: 25, move: 25 }, sell: [12, 24, 48] },
    restHeal: 0.2, floorHeal: 0.3, clearRevive: 0.3, doorWait: 2.5, soloWait: 0.4, clearWait: 0.6, endWait: 1.2, intro: 1.2, hall: 240, objR: 150, crackR: 150, crackW: 60,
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
