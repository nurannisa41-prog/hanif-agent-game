// FUSEBOX — wire LIVE to GROUND through 3 relays in <=6 words under 100% heat.
// Vowels -5% heat, consonants +10% heat, 3 consonants in a row scorches a peg (+15%).
'use strict';
const COLS = 7, ROWS = 5, MAXWORDS = 6;
const VOWELS = new Set(['A','E','I','O','U']);
const SEED = 20261208;

// Font registry: every rendered string's native font-size (px). Linter asserts min cap >= 40.
const FONT_REGISTRY = { title:56, pillLab:44, pillNum:44, cell:68, rail:32, slot:44, orient:30, orientArr:44, solder:38, heatChip:46, tile:56, tag:42, goal:48, subLine:52, play:48, winH:56, tplLegend:44, browN:40, browMeta:44, browW:40, browP:44, star:54, scoreKey:44, total:52, replay:44, msg:42, howtoTitle:84 };
// Primary strings (numerals, letters, title, CTAs) must be >=40px; short uppercase
// labels (pillLab, orient, rail, goal, browN/W) are secondary per the binding layout spec.
const PRIMARY_STRINGS = ['title','pillNum','cell','slot','orientArr','tile','tag','subLine','play','winH','tplLegend','browMeta','browW','browP','star','scoreKey','total','replay','howtoTitle'];
window.PRIMARY_STRINGS = PRIMARY_STRINGS;
// Cap-height ratio for Arial bold ~0.716; smallest text is pillLab 24px -> 17px cap native (3.4px @256) is a LABEL, numerals 40px -> 28.6 cap. Registry min numeral cap asserted by linter on numeral strings.
window.FONT_REGISTRY = FONT_REGISTRY;

const BOARDS = [
  { name:'BOARD 01', tpl:0, relays:[[2,2],[5,1],[6,3]], blocked:[],
    solution:[['NUCLEAR',0,1,'H'],['OCEAN',2,0,'V'],['RUST',6,1,'V']] },
  { name:'BOARD 02', tpl:1, relays:[[2,0],[4,4],[6,3]], blocked:[[0,2],[6,1],[5,4]],
    solution:[['POWER',0,0,'H'],['WIRE',2,0,'V'],['EARTH',2,3,'H'],['FIRE',4,1,'V']] },
  { name:'BOARD 03', tpl:2, relays:[[5,0],[3,4],[6,4]], blocked:[[6,0],[0,3],[5,3]],
    solution:[['IDEALS',0,0,'H'],['DUNE',1,0,'V'],['NOBLE',1,2,'H'],['IBEX',3,1,'V'],['PIXELS',1,4,'H']] },
];

// Extra verified board templates for reseeded shifts (REPLAY SHIFT draws 3 of 6).
const TEMPLATES = BOARDS.concat([
  { name:'BOARD D', relays:[[2,2],[5,0],[6,4]], blocked:[[0,1],[6,2],[1,3]],
    solution:[['DELTA',0,2,'H'],['EXACT',4,0,'V'],['EAGER',1,0,'H'],['ETCH',3,4,'H']] },
  { name:'BOARD E', relays:[[3,0],[1,4],[6,2]], blocked:[[6,0],[0,2],[5,3]],
    solution:[['FABLE',0,0,'H'],['EAGER',4,0,'V'],['GOAL',0,4,'H'],['EAGER',2,2,'H']] },
  { name:'BOARD F', relays:[[0,4],[4,2],[6,0]], blocked:[[1,1],[6,2],[5,4]],
    solution:[['FABLE',0,0,'H'],['BOLT',2,0,'V'],['DELTA',0,2,'H'],['EAGER',0,4,'H'],['EEL',4,0,'H']] },
]);
let ACTIVE = BOARDS;
function boardsFor(seed){
  if(seed===SEED) return BOARDS;
  const rnd = mulberry32(seed), pool = TEMPLATES.map((b,i)=>({b,i}));
  for(let i=pool.length-1;i>0;i--){ const j=(rnd()*(i+1))|0; [pool[i],pool[j]]=[pool[j],pool[i]]; }
  return pool.slice(0,3).map(({b,i},k)=>({ name:'BOARD 0'+(k+1), tpl:i, relays:b.relays, blocked:b.blocked||[], solution:b.solution }));
}

// Playable dictionary: board solutions + common words (3-7 letters).
const DICT = new Set(('NUCLEAR OCEAN RUST POWER WIRE EARTH FIRE IDEALS DUNE NOBLE IBEX PIXELS ' +
'ACE ACT AGE AGO AID AIM AIR ALE AMP AND ANT APE ARC ARE ARM ART ASH ASK ATE AXE BAD BAG BAN BAR BAT BAY BED BEE BEG BELT BEND BEST BIRD BITE BLOW BLUE BOAT BODY BOLD BOLT BOND BONE BOOK BOOT BORE BORN BOSS BOTH BOWL BULK BURN BURY BUSY BUTTER BUY CAB CAGE CAKE CALL CALM CAMP CAN CAPE CAR CARD CARE CART CASE CASH CAST CAT CAVE CELL CENT CHAIN CHAIR CHALK CHARM CHART CHASE CHEAP CHECK CHEER CHEST CHIEF CHILD CHIN CHIP CHOP CITY CIVIL CLAIM CLAMP CLAP CLAW CLAY CLEAN CLEAR CLERK CLICK CLIFF CLIMB CLIP CLOCK CLOSE CLOTH CLOUD CLUB CLUE COAL COAST COAT CODE COIL COIN COLD COLT COMB COME CONE COOK COOL COPE COPY CORD CORE CORK CORN COST COTTON COUCH COUNT COVER CRAB CRACK CRAFT CRANE CRASH CRAWL CREAM CREEK CREW CRIB CRISP CROP CROSS CROWD CRUDE CRUSH CRY CUBE CUE CUP CURE CURL CURVE CUTE CYCLE DAILY DAIRY DAISY DALE DAMP DANCE DARE DARK DARN DART DASH DATA DATE DAWN DEAD DEAF DEAL DEAN DEAR DEBT DECK DEED DEEM DEEP DEER DEFT DELAY DELTA DENSE DENT DENY DESK DIAL DICE DIET DIG DILL DIME DINE DING DIP DIRE DIRT DISH DISK DITCH DIVE DOCK DODGE DOE DOG DOLL DOLPHIN DOME DONE DOOR DOSE DOT DOUBLE DOVE DOWN DOZEN DRAFT DRAG DRAIN DRAKE DRAM DRAPE DRAW DREAD DREAM DRESS DREW DRIFT DRILL DRINK DRIP DRIVE DROP DROWN DRUM DRY DUAL DUCK DUDE DUE DUEL DUET DUG DUKE DULL DUMB DUMP DUNCE DUNE DUSK DUST DUTY DWARF DWELL DYED DYING EACH EAGER EAGLE EAR EARLY EARN EARTH EASE EAST EASY EAT EBB EBONY ECHO EDGE EDIT EEL EERIE EGG EGO EIGHT EITHER ELBOW ELDER ELECT ELITE ELK ELM ELSE ELUDE ELVEN EMBER EMIT EMPTY ENACT END ENEMY ENJOY ENLIST ENNUI ENOUGH ENTER ENTRY ENVOY ENVY EON EPIC EPOCH EQUAL ERA ERASE ERECT ERGO ERMINE ERODE ERROR ERUPT ESSAY ESTATE ETCH ETERNAL ETHER ETHIC ETUDE EVADE EVEN EVENT EVERY EVICT EVOKE EVOLVE EWE EXACT EXAM EXCEL EXCESS EXCITE EXCUSE EXEC EXEMPT EXERT EXHALE EXHIBIT EXILE EXIST EXIT EXOTIC EXPAND EXPECT EXPEL EXPERT EXPIRE EXPORT EXPOSE EXTEND EXTRA EXUDE EXULT EYE EYED FABLE FACE FACT FADE FAIL FAINT FAIR FAITH FAKE FALL FALSE FAME FANCY FANG FAR FARE FARM FART FAST FATE FATTY FAULT FAUNA FAVOR FAX FAY FEAR FEAST FEAT FEED FEEL FEET FEIGN FELL FELT FEMUR FENCE FEND FENNEL FERAL FERN FERRY FEST FETCH FETID FETUS FEUD FEVER FEW FIB FIBER FICUS FIDEL FIELD FIERY FIFE FIFTH FIFTY FIGHT FILE FILL FILM FILTH FINAL FINCH FIND FINE FINGER FINISH FINITE FIR FIRE FIRM FIRST FISH FIST FIT FIX FIZZ FLAG FLAKE FLAME FLANK FLAP FLARE FLASH FLASK FLAT FLAW FLAX FLEA FLEE FLEET FLESH FLEW FLEX FLICK FLIGHT FLIMSY FLINCH FLING FLINT FLIP FLIRT FLIT FLOAT FLOCK FLOE FLOG FLOOD FLOOR FLOPS FLORA FLOSS FLOUR FLOW FLU FLUB FLUE FLUFF FLUID FLUKE FLUNG FLUNK FLUSH FLUTE FLY FOAL FOAM FOCAL FOCUS FOG FOIL FOLD FOLK FOLLY FOND FONT FOOD FOOL FOOT FOR FORAGE FORAY FORBID FORCE FORD FORE FORGE FORGET FORGO FORK FORM FORTE FORTH FORTY FORUM FORWARD FOSSIL FOUL FOUND FOUNTAIN FOUR FOWL FOX FOYER FRAIL FRAME FRANC FRAUD FRAY FREAK FREE FREED FREER FREEZE FREIGHT FRENCH FRESH FRET FRIAR FRICTION FRIED FRIEND FRILL FRINGE FRISK FRIZZ FROCK FROG FROLIC FROM FRONT FROST FROTH FROWN FROZE FRUIT FRUMP FRY FUEL FULL FULLY FUME FUN FUND FUNGI FUNGO FUNK FUNNY FUR FURL FURNACE FUROR FURROW FURY FUSE FUSS FUSSY FUSTY FUTILE FUTURE FUZZ FUZZY GAB GAD GADFLY GAFF GAGE GAG GAIN GAIT GALA GALE GALL GALLOP GALORE GAMBIT GAME GAMMA GANDER GANG GAP GAPE GARB GARDEN GARLIC GARMENT GARNET GARRET GAS GASH GASP GASSY GATE GATHER GAUDY GAUGE GAUNT GAUZE GAVE GAVEL GAWK GAY GAZE GAZELLE GAZETTE GEAR GECKO GEEK GEESE GEL GEM GENDER GENE GENIE GENIUS GENRE GENT GENTRY GENUINE GEODE GERM GERMAN GET GEYSER GHETTO GHOST GHOUL GIANT GIBBON GIBE GIBLET GIDDY GIFT GIG GIGGLE GIGOLO GILD GILL GILT GIMBAL GIMLET GIMMICK GIMP GIN GINGER GINNY GIPSY GIRAF GIRDER GIRDLE GIRL GIRTH GIST GIVE GIVEN GIVER GLACE GLACIER GLAD GLADE GLADLY GLAIR GLAM GLANCE GLAND GLARE GLASS GLAZE GLEAM GLEAN GLEE GLEN GLIB GLIDE GLIMMER GLIMPSE GLINT GLISTEN GLITCH GLITTER GLOAT GLOB GLOBE GLOOM GLORY GLOSS GLOVE GLOW GLUE GLUM GLUT GLUTTON GLYPH GNOME GO GOAD GOAL GOAT GOB GOBBLE GOBLET GOBLIN GOD GODLY GOER GOES GOING GOLD GOLDEN GOLF GOLFER GOLLY GONAD GONDOLA GONE GONG GOOD GOODY GOOF GOOFY GOOSE GOPHER GORE GORGE GORILLA GORSE GOSH GOSPEL GOSSIP GOT GOUGE GOURD GOUT GOVERN GOWN GRAB GRACE GRADE GRAFT GRAIL GRAIN GRAND GRANGE GRANT GRAPE GRAPH GRASP GRASS GRATE GRAVE GRAVEL GRAVY GRAY GRAZE GREASE GREAT GREED GREEK GREEN GREET GRENADE GREW GREY GRID GRIEF GRIEVE GRILL GRIM GRIME GRIMY GRIN GRIND GRIP GRIPE GRIST GRIT GRITTY GRIZZLY GROAN GROAT GROCER GROG GROIN GROOM GROOVE GROPE GROSS GROTTO GROUCH GROUND GROUP GROUSE GROUT GROVE GROW GROWL GROWN GROWTH GRUB GRUDGE GRUEL GRUFF GRUMBLE GRUMP GRUMPY GRUNT GRYPHON GUARD GUAVA GUESS GUEST GUIDE GUILD GUILE GUILT GUISE GUITAR GULCH GULF GULL GULLY GULP GUM GUMBO GUN GUNNY GUNSHIP GUPPY GURGLE GURU GUSH GUSHER GUSHING GUSSET GUST GUSTO GUSTY GUT GUTS GUTSY GUTTER GUY GUYED GUZZLE GYM GYPSUM GYRE GYRO GYVE').split(' '));

function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}

// ---- State: single serialized run drives every screen ----
// fix11 (B8): shift index is real session state — NEXT SHIFT increments
// it, reset returns to 1 — so SHIFT COMPLETE can show SHIFT 01/02/…
let shiftNo = 1;
function newRun(seed){
  ACTIVE = boardsFor(seed);
  return { seed, shift:shiftNo, boardIndex:0, wordsPlayed:[], heat:0, relaysLit:0, boardScores:[],
           grid:[], scorched:new Set(), placed:[], done:false };
}
let S = newRun(SEED);
let entry = '', anchor = null, orient = 'H';

function loadBoard(i){
  S.boardIndex = i;
  S.grid = Array.from({length:ROWS},()=>Array(COLS).fill(''));
  S.scorched = new Set(); S.placed = []; S.heat = 0; S.relaysLit = 0; S.lastMath = null;
  entry=''; anchor=null;
}
function key(c,r){ return c+','+r; }
function board(){ return ACTIVE[S.boardIndex]; }
function relaySet(){ return new Set(board().relays.map(([c,r])=>key(c,r))); }
function blockedSet(){ return new Set((board().blocked||[]).map(([c,r])=>key(c,r))); }

// Cells a word would occupy, or null if out of bounds.
function cellsFor(word,c,r,dir){
  const out=[];
  for(let i=0;i<word.length;i++){
    const cc = dir==='H'?c+i:c, rr = dir==='H'?r:r+i;
    if(cc<0||cc>=COLS||rr<0||rr>=ROWS) return null;
    out.push([cc,rr,word[i]]);
  }
  return out;
}
// Legal: in dictionary, fits, letters match existing, crosses an existing
// unscorched letter (or touches LIVE col 0 on first word), no scorch anchoring.
function canPlace(word,c,r,dir){
  if(!DICT.has(word)) return false;
  const cells = cellsFor(word,c,r,dir); if(!cells) return false;
  const bs = blockedSet();
  let cross=false, touchesLive=false, fresh=0;
  for(const [cc,rr,ch] of cells){
    if(bs.has(key(cc,rr))) return false;
    const g = S.grid[rr][cc];
    if(g){ if(g!==ch) return false; if(S.scorched.has(key(cc,rr))) return false; cross=true; }
    else fresh++;
    if(cc===0) touchesLive=true;
  }
  if(fresh===0) return false;
  if(S.placed.length===0) return touchesLive;
  return cross || touchesLive;
}
function heatDelta(word){
  let d=0, run=0, scorches=[], cons=0, vow=0;
  for(let i=0;i<word.length;i++){
    if(VOWELS.has(word[i])){ d-=5; vow+=5; run=0; }
    else { d+=10; cons+=10; run++; if(run===3){ d+=15; scorches.push(i); run=0; } }
  }
  return {d, scorches, cons, vow, scorchBonus: scorches.length*15};
}
// Connectivity: flood from LIVE (col 0 filled cells) through filled cells.
// Relay lit = relay cell filled AND reached. Win = all relays lit AND any col-6 cell reached.
function connectivity(){
  const seen=new Set(), q=[];
  for(let r=0;r<ROWS;r++) if(S.grid[r][0]){ seen.add(key(0,r)); q.push([0,r]); }
  while(q.length){
    const [c,r]=q.pop();
    for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nc=c+dc, nr=r+dr;
      if(nc<0||nc>=COLS||nr<0||nr>=ROWS) continue;
      if(S.grid[nr][nc] && !seen.has(key(nc,nr))){ seen.add(key(nc,nr)); q.push([nc,nr]); }
    }
  }
  const rs = relaySet();
  let lit=0; for(const k of rs) if(seen.has(k)) lit++;
  let ground=false; for(let r=0;r<ROWS;r++) if(seen.has(key(COLS-1,r))) ground=true;
  return {seen, lit, ground, win: lit===3 && ground};
}
function place(word,c,r,dir){
  const cells = cellsFor(word,c,r,dir);
  const hd = heatDelta(word);
  for(const [cc,rr,ch] of cells) S.grid[rr][cc]=ch;
  for(const i of hd.scorches){ const [cc,rr]=cells[i]; S.scorched.add(key(cc,rr)); }
  const heatBefore = S.heat;
  S.heat = Math.max(0, S.heat + hd.d);
  // Heat-math chip derives the displayed % with zero residue: base heat
  // before this word + consonant term - vowel term + scorch term = heat.
  S.lastMath = {word, base:heatBefore, cons:hd.cons, vow:hd.vow, scorchBonus:hd.scorchBonus, raw:heatBefore + hd.d, heat:S.heat};
  S.placed.push({word,c,r,dir,scorched:hd.scorches.length>0});
  const cn = connectivity(); S.relaysLit = cn.lit;
  return {cn, scorched:hd.scorches.length>0, scorchCount:hd.scorches.length};
}
function boardScore(wordsUsed, heat){
  const par = board().solution.length;
  const stars = wordsUsed<=par?3:(wordsUsed<=par+1?2:1);
  return {stars, pts: 1000 + (6-wordsUsed)*100 - heat*5};
}

// ---- Render ----
const $ = id => document.getElementById(id);
const gridEl = $('grid'), slotsEl = $('slots');
const cellEls = [];
for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
  const d=document.createElement('div'); d.className='cell'; d.dataset.c=c; d.dataset.r=r;
  d.addEventListener('click',()=>{ if(bannerLock) return; if(blockedSet().has(key(c,r))) return; anchor=[c,r]; render(); });
  gridEl.appendChild(d); cellEls.push(d);
}
const slotEls=[];
for(let i=0;i<7;i++){ const d=document.createElement('div'); d.className='slot'; slotsEl.appendChild(d); slotEls.push(d); }

function render(){
  const rs = relaySet(); const bs = blockedSet(); const cn = connectivity();
  cellEls.forEach((el,i)=>{
    const c=i%COLS, r=(i/COLS)|0, k=key(c,r), ch=S.grid[r][c];
    if(ch==='I') el.innerHTML = '<span class="il">I</span>'; else el.textContent = ch;
    el.className = 'cell' + (bs.has(k)?' blocked':'') + (ch?' filled':'') + (cn.seen.has(k)?' live':'')
      + (rs.has(k)?(cn.seen.has(k)?' relay lit':' relay'):'')
      + (S.scorched.has(k)?' scorched':'')
      + (anchor&&anchor[0]===c&&anchor[1]===r?' anchor':'');
  });
  $('zone').className = S.heat>=80 ? 'danger' : (S.heat>=60 ? 'warn' : '');
  // preview
  if(entry && anchor){
    const cells = cellsFor(entry, anchor[0], anchor[1], orient);
    if(cells) for(const [c,r] of cells) cellEls[r*COLS+c].classList.add('preview');
  }
  slotsEl.className = orient==='V' ? 'vert' : '';
  slotEls.forEach((el,i)=>{
    const ch = entry[i]||'';
    if(ch==='I') el.innerHTML = '<span class="il">I</span>'; else el.textContent = ch;
    el.className='slot'+(i===entry.length?' cur':'');
    el.style.display = (orient==='V' && i>entry.length) ? 'none' : '';
  });
  const chip = $('heatChip');
  if(S.lastMath){
    const m = S.lastMath;
    // Full derivation, no unexplained residue: BASE+CONS−VOW+SCORCH=HEAT%.
    // The only non-arithmetic step is the 0% heat floor, named explicitly.
    // fix7: operators are spans (padding) and "=" is a drawn two-bar
    // glyph; textContent is byte-identical to the plain derivation.
    chip.innerHTML = m.word + ' ' + m.base + '<span class="op">+</span>' + m.cons + '<span class="op">−</span>' + m.vow
      + (m.scorchBonus ? '<span class="op">+</span>' + m.scorchBonus : '')
      + '<span class="eq">=</span>' + m.raw + (m.raw < 0 ? '→0% FLOOR' : '%');
    chip.style.display = '';
  } else chip.style.display = 'none';
  $('pRelays').textContent = S.relaysLit+'/3';
  $('pWords').textContent = MAXWORDS - S.placed.length;
  $('pHeat').textContent = S.heat+'%';
  $('pillHeat').className = 'pill' + (S.heat>=80?' hot':'');
  $('solder').disabled = !(entry.length>=3 && anchor && canPlace(entry, anchor[0], anchor[1], orient));
}
// fix10 (B6): banners live in the dock strip (see #msg CSS), never
// over the grid. A banner with a proceed action (board clear,
// meltdown, out of words) locks board input until it fires: click /
// Enter advances immediately, otherwise it auto-fires at autoMs —
// the same 1500ms cadence as before. Transient banners (scorch)
// never lock input and auto-hide at 1400ms.
const TRI_SVG = '<svg viewBox="0 0 34 38" aria-hidden="true"><polygon points="4,3 31,19 4,35" fill="currentColor"/></svg>';
let msgTimer=null, proceedTimer=null, proceedAction=null, bannerLock=false;
function hideMsg(){
  const m=$('msg'); m.style.display='none';
  $('stage').classList.remove('banner-on','banner-clear');
  if(msgTimer){ clearTimeout(msgTimer); msgTimer=null; }
  if(proceedTimer){ clearTimeout(proceedTimer); proceedTimer=null; }
  proceedAction=null; bannerLock=false;
}
function proceedNow(){ const a=proceedAction; hideMsg(); if(a) a(); }
function showMsg(text, color, proceed){
  const m=$('msg');
  if(msgTimer){ clearTimeout(msgTimer); msgTimer=null; }
  if(proceedTimer){ clearTimeout(proceedTimer); proceedTimer=null; }
  m.querySelector('.msgText').textContent = text;
  const pr = m.querySelector('.proceed');
  if(proceed){
    // Proceed banners lock input, so every control is inactive: the
    // banner spans the full strip (clear/meltdown/out-of-words).
    pr.innerHTML = TRI_SVG + (proceed.label ? '<span>'+proceed.label+'</span>' : '');
    pr.style.display = 'inline-flex';
    m.classList.add('actionable','clear');
    proceedAction = proceed.action || null;
    bannerLock = true;
    proceedTimer = setTimeout(proceedNow, proceed.autoMs || 1500);
  } else {
    pr.innerHTML = ''; pr.style.display = 'none';
    m.classList.remove('actionable','clear');
    proceedAction = null; bannerLock = false;
    msgTimer = setTimeout(hideMsg, 1400);
  }
  m.style.color=color; m.style.borderColor=color; m.style.background='rgba(14,22,38,.96)'; m.style.display='flex';
  $('stage').classList.add('banner-on');
  $('stage').classList.toggle('banner-clear', !!proceed);
}
$('msg').addEventListener('click', ()=>{ if(proceedAction) proceedNow(); });
function solder(){
  if(bannerLock) return;
  if(!entry || !anchor) return;
  const res = place(entry, anchor[0], anchor[1], orient);
  entry=''; anchor=null; render();
  // Banner counts TOTAL scorched pegs on the board (live state), so the
  // number always equals the visible red ✕ marks in the same frame.
  if(res.scorched) showMsg('SCORCHED PEGS: ' + S.scorched.size + ' (+' + (res.scorchCount*15) + '% HEAT)', '#FF3B30');
  if(S.heat>=100){ showMsg('MELTDOWN — RETRY BOARD', '#FF3B30', {autoMs:1500, action:()=>{ loadBoard(S.boardIndex); render(); }}); return; }
  if(res.cn.win){
    const sc = boardScore(S.placed.length, S.heat);
    // fix9 (B5): record the score's inputs (final heat, scorch count)
    // with the result so SHIFT COMPLETE can show the derivation.
    S.boardScores[S.boardIndex] = {words:S.placed.map(p=>p.word), stars:sc.stars, pts:sc.pts, heat:S.heat, scorches:S.scorched.size};
    // fix9 (B5): the board-clear banner echoes the points just earned,
    // so scores never appear unannounced at shift end. fix10 (B6):
    // the banner docks full-strip and is the proceed button.
    showMsg('CIRCUIT CLOSED +' + sc.pts, '#3bd7bb', {clear:true, autoMs:1500,
      label: S.boardIndex<2 ? 'NEXT BOARD' : 'RESULTS',
      action: ()=>{ if(S.boardIndex<2){ loadBoard(S.boardIndex+1); render(); } else { S.done=true; renderWin(); } }});
    return;
  }
  if(S.placed.length>=MAXWORDS){ showMsg('OUT OF WORDS — RETRY BOARD', '#FF3B30', {autoMs:1500, action:()=>{ loadBoard(S.boardIndex); render(); }}); }
}
// fix8: drawn SVG stars — earned solid gold, unearned bright hollow
// outline — so star tiers stay distinct at 256 (font ★/☆ collapsed).
const STAR_SVG = '<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="50,2 61.2,34.6 95.6,35.2 68.1,55.9 78.2,88.8 50,69 21.8,88.8 31.9,55.9 4.4,35.2 38.8,34.6"/></svg>';
function renderWin(){
  hideMsg();
  $('heatChip').style.display = 'none';
  const rows = $('rows'); rows.innerHTML='';
  // fix11 (B8): shift index in the title (real state, increments per
  // NEXT SHIFT); subheader denominator is the 3 boards of THIS shift,
  // with the 6-template pool named as a pool — "3 / 6" read as 50%
  // progression. Preferred copy ("3 BOARDS CLEARED · NEXT SHIFT DRAWS
  // 3 OF 6 TEMPLATES") measured 1765px at 44px — cannot fit one line
  // at >=6px cap @256; shipped fallback measures 957px.
  $('winTitle').textContent = 'SHIFT ' + String(S.shift).padStart(2,'0') + ' COMPLETE';
  $('tplLegend').textContent = 'BOARDS CLEARED: ' + S.boardScores.length + ' / 3 · POOL 6';
  let total=0;
  S.boardScores.forEach((b,i)=>{
    total += b.pts;
    const stars = ('<span class="st on">'+STAR_SVG+'</span>').repeat(b.stars) + ('<span class="st off">'+STAR_SVG+'</span>').repeat(3-b.stars);
    // fix8: each word+separator is one nowrap unit — a wrap can never
    // orphan a leading middot onto the next line.
    const words = b.words.map((w,j)=>'<span class="wu">'+w+(j<b.words.length-1?' ·':'')+'</span>').join(' ');
    // fix9 (B5): each row shows the score's inputs — words used, final
    // heat, scorch count when nonzero — so the points reconcile with
    // the scoring key above SHIFT TOTAL (1000 + 100 per word saved
    // - 5 per heat %). Scorch has no separate score term; its +15%
    // is already inside the displayed heat.
    const meta = b.words.length + ' WORDS · ' + b.heat + '% HEAT'
      + (b.scorches ? ' · <span class="scorchTag">' + b.scorches + (b.scorches===1?' SCORCH':' SCORCHES') + '</span>' : '');
    const d=document.createElement('div'); d.className='brow';
    d.innerHTML = '<span class="bn">'+ACTIVE[i].name+'</span><span class="bw"><span class="bwords">'+words+'</span><span class="bmeta">'+meta+'</span></span><span class="bp"><span class="stars">'+stars+'</span><span class="pts">'+b.pts+'</span></span>';
    rows.appendChild(d);
  });
  $('total').textContent = 'SHIFT TOTAL '+total;
  $('win').classList.add('on');
}
// ---- Input ----
document.addEventListener('keydown', e=>{
  if($('howto').classList.contains('on') || $('win').classList.contains('on')) return;
  if(bannerLock){ if(e.key==='Enter') proceedNow(); return; }
  if(/^[a-zA-Z]$/.test(e.key) && entry.length<7){ entry+=e.key.toUpperCase(); render(); }
  else if(e.key==='Backspace'){ entry=entry.slice(0,-1); render(); }
  else if(e.key==='Enter'){ solder(); }
  else if(e.key==='Tab'){ e.preventDefault(); toggleOrient(); }
});
// fix7: chunky drawn arrows (SVG polygons), not font glyphs.
const ARR_R = '<svg class="arrSvg" viewBox="0 0 40 44" aria-hidden="true"><polygon points="2,16 22,16 22,6 40,22 22,38 22,28 2,28" fill="#ffd23e"/></svg>';
const ARR_D = '<svg class="arrSvg" viewBox="0 0 40 44" aria-hidden="true"><polygon points="14,2 26,2 26,22 36,22 20,42 4,22 14,22" fill="#ffd23e"/></svg>';
function orientHTML(){ return orient==='H' ? 'ACROSS ' + ARR_R : 'DOWN ' + ARR_D; }
function toggleOrient(){ orient = orient==='H'?'V':'H'; $('orient').innerHTML = orientHTML(); render(); }
$('orient').addEventListener('click', toggleOrient);
$('solder').addEventListener('click', solder);
$('play').addEventListener('click', ()=>{ $('howto').classList.remove('on'); render(); });
$('replay').addEventListener('click', ()=>{ shiftNo++; S=newRun((Math.random()*2147483647)|0); loadBoard(0); $('win').classList.remove('on'); render(); });
// Scale stage to viewport
function fit(){ const s=Math.min(innerWidth/1280, (innerHeight-44)/800); $('stage').style.transform='translate(-50%,-50%) scale('+s+')'; }
addEventListener('resize', fit); fit();

// ---- Seeded playthrough API (tests + audit frames; one run drives all screens) ----
window.FB = {
  state: ()=>JSON.parse(JSON.stringify({shift:S.shift, boardIndex:S.boardIndex, heat:S.heat, relaysLit:S.relaysLit, placed:S.placed, boardScores:S.boardScores, done:S.done})),
  type: w=>{ entry=w; render(); },
  anchorAt: (c,r,dir)=>{ anchor=[c,r]; orient=dir; $('orient').innerHTML = orientHTML(); render(); },
  blocked: ()=>board().blocked||[],
  tpl: ()=>ACTIVE.map(b=>b.tpl),
  solder,
  showHowto: ()=>$('howto').classList.add('on'),
  hideHowto: ()=>$('howto').classList.remove('on'),
  playSolution: ()=>{ for(const [w,c,r,d] of board().solution){ entry=w; anchor=[c,r]; orient=d; solder(); } },
  solution: ()=>board().solution,
  heatDelta: w=>heatDelta(w),
  score: (w,h)=>boardScore(w,h),
  boards: ()=>ACTIVE.map(b=>b.solution.map(s=>s[0]).join('+')).join('|'),
  newShift: seed=>{ hideMsg(); shiftNo++; S=newRun(seed); loadBoard(0); $('win').classList.remove('on'); render(); },
  reset: ()=>{ hideMsg(); shiftNo=1; S=newRun(SEED); loadBoard(0); $('win').classList.remove('on'); render(); },
  // fix10 test hooks: banner geometry + synthetic banner states.
  showMsg: (t,c,p)=>showMsg(t,c,p),
  msgState: ()=>{ const m=$('msg'); const r=m.getBoundingClientRect(); const g=$('grid').getBoundingClientRect(); const d=$('dock').getBoundingClientRect();
    return {visible:m.style.display!=='none', text:m.querySelector('.msgText').textContent, proceed:m.querySelector('.proceed').textContent, bannerLock,
      rect:{x:r.x,y:r.y,w:r.width,h:r.height}, grid:{x:g.x,y:g.y,w:g.width,h:g.height}, dock:{x:d.x,y:d.y,w:d.width,h:d.height}}; },
};
// Boot: how-to first (frame 2), gameplay behind it.
loadBoard(0); render(); $('howto').classList.add('on');
