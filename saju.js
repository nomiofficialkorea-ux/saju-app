/* 사주첩 계산 및 문장 엔진
 * 만세력 계산은 lunar-javascript (v1.7.9, MIT) 사용 — 임의 난수 없음.
 * 노출: window.SAJU (브라우저) / module.exports (node 검증용)
 */
(function (global) {
  var isNode = (typeof module !== 'undefined' && typeof require === 'function');
  var L = isNode ? require('./lunar.js') : global;
  var Solar = L.Solar, Lunar = L.Lunar, LunarUtil = L.LunarUtil;

  var STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var STEM_KO = { '甲': '갑', '乙': '을', '丙': '병', '丁': '정', '戊': '무', '己': '기', '庚': '경', '辛': '신', '壬': '임', '癸': '계' };
  var STEM_ELEM = { '甲': '목', '乙': '목', '丙': '화', '丁': '화', '戊': '토', '己': '토', '庚': '금', '辛': '금', '壬': '수', '癸': '수' };
  var ZHI_ELEM = { '子': '수', '丑': '토', '寅': '목', '卯': '목', '辰': '토', '巳': '화', '午': '화', '未': '토', '申': '금', '酉': '금', '戌': '토', '亥': '수' };
  var ZHI_KO = { '子': '자', '丑': '축', '寅': '인', '卯': '묘', '辰': '진', '巳': '사', '午': '오', '未': '미', '申': '신', '酉': '유', '戌': '술', '亥': '해' };
  var ELEMS = ['목', '화', '토', '금', '수'];
  var ELEM_HANJA = { '목': '木', '화': '火', '토': '土', '금': '金', '수': '水' };
  var ELEM_MEANING = {
    '목': '자라남·기획·시작',
    '화': '드러냄·열정·관계',
    '토': '버팀·신뢰·중심',
    '금': '끊음·기준·정리',
    '수': '읽음·지혜·유연'
  };
  var SHENGXIAO_KO = { '鼠': '쥐', '牛': '소', '虎': '호랑이', '兔': '토끼', '龍': '용', '龙': '용', '蛇': '뱀', '馬': '말', '马': '말', '羊': '양', '猴': '원숭이', '鷄': '닭', '鸡': '닭', '狗': '개', '豬': '돼지', '猪': '돼지' };
  var ELEM_BODY = { '목': '간·눈·목덜미', '화': '심장·혈압·잠', '토': '위·소화·허리', '금': '폐·피부·호흡', '수': '신장·방광·아랫배' };

  // 받침에 따라 조사를 고른다 (을/를, 이/가, 은/는, 으로/로)
  function josa(word, pair) {
    var w = String(word).replace(/[^가-힣a-zA-Z0-9]$/, '');
    var last = w.charAt(w.length - 1);
    var code = last.charCodeAt(0);
    var hasBatchim;
    if (code >= 0xAC00 && code <= 0xD7A3) hasBatchim = ((code - 0xAC00) % 28) !== 0;
    else hasBatchim = /[0-9lLmMnNrR]/.test(last) && !/[02689]/.test(last);
    var map = {
      '을': hasBatchim ? '을' : '를', '를': hasBatchim ? '을' : '를',
      '이': hasBatchim ? '이' : '가', '가': hasBatchim ? '이' : '가',
      '은': hasBatchim ? '은' : '는', '는': hasBatchim ? '은' : '는',
      '과': hasBatchim ? '과' : '와', '와': hasBatchim ? '과' : '와',
      '으로': hasBatchim ? '으로' : '로', '로': hasBatchim ? '으로' : '로'
    };
    return map[pair] || pair;
  }

  function next(e) { return { '목': '화', '화': '토', '토': '금', '금': '수', '수': '목' }[e]; } // 내가 생하는
  function ctrl(e) { return { '목': '토', '토': '수', '수': '화', '화': '금', '금': '목' }[e]; } // 내가 극하는
  function isYang(gan) { return STEMS.indexOf(gan) % 2 === 0; }

  function shishen(dayGan, gan) {
    var de = STEM_ELEM[dayGan], ge = STEM_ELEM[gan];
    var same = (STEMS.indexOf(dayGan) % 2) === (STEMS.indexOf(gan) % 2);
    if (ge === de) return same ? '비견' : '겁재';
    if (next(de) === ge) return same ? '식신' : '상관';
    if (ctrl(de) === ge) return same ? '편재' : '정재';
    if (ctrl(ge) === de) return same ? '편관' : '정관';
    if (next(ge) === de) return same ? '편인' : '정인';
    return '비견';
  }
  function category(s) {
    if (s === '비견' || s === '겁재') return '비겁';
    if (s === '식신' || s === '상관') return '식상';
    if (s === '편재' || s === '정재') return '재성';
    if (s === '편관' || s === '정관') return '관성';
    return '인성';
  }
  var CAT_MEAN = {
    '비겁': '나와 같은 기운 — 동료, 경쟁, 내 주장',
    '식상': '내가 밖으로 내보내는 기운 — 말, 재능, 활동',
    '재성': '내가 다루는 결실 — 돈, 현실, 성과',
    '관성': '나를 누르고 세우는 기운 — 책임, 직장, 규칙',
    '인성': '나를 채우는 기운 — 배움, 보호, 정보'
  };

  // 지장간 가중치 (본기 > 중기 > 여기). 표준 통용 비율을 단순화한 값.
  var HIDE_W = { 1: [1.0], 2: [0.7, 0.3], 3: [0.6, 0.25, 0.15] };

  var STEM_TEXT = {
    '甲': {
      symbol: '큰 나무', short: '곧게 자라는 큰 나무',
      lines: [
        '한번 정한 방향으로 밀고 나가는 힘이 세요. 남이 뭐라 해도 쉽게 흔들리지 않아요.',
        '사람을 아우르는 그릇이 커서 모임에서 자연스럽게 중심이 돼요.',
        '다만 속으로는 생각이 많아 혼자 삭이는 날이 있어요.'
      ],
      strength: '밀고 나가는 추진력, 사람을 품는 넓은 마음',
      caution: '휘어지지 않으려다 사람과 부딪히기 쉬워요. 한 번 져 주는 게 오래 이기는 길이에요.',
      fit: '기획, 브랜드, 교육, 조직을 이끄는 일'
    },
    '乙': {
      symbol: '풀과 덩굴', short: '바람에 눕다 다시 일어나는 풀',
      lines: [
        '부드럽게 사람과 관계를 이어 가는 재주가 있어요.',
        '고집을 밖으로 드러내지 않지만 속은 누구보다 단단해요.',
        '작은 것도 오래 챙기는 꼼꼼함이 있어요.'
      ],
      strength: '관계를 잇는 감각, 오래 가는 끈기',
      caution: '눈치를 보느라 하고 싶은 말을 삼키는 날이 많아요. 한 번은 먼저 말해 보세요.',
      fit: '영업, 상담, 디자인, 꾸준히 쌓는 일'
    },
    '丙': {
      symbol: '태양', short: '숨김없이 밝히는 태양',
      lines: [
        '기분이 얼굴에 그대로 드러나고, 웃으면 주변이 환해져요.',
        '사람 앞에 서는 일을 즐기고, 말로 분위기를 만드는 힘이 있어요.',
        '화끈하게 시작하는 대신 마무리가 느슨해질 때가 있어요.'
      ],
      strength: '밝은 기운, 사람을 움직이는 말',
      caution: '욱하는 순간이 있어요. 한 박자 쉬면 후회할 일이 줄어요.',
      fit: '콘텐츠, 판매, 강연, 사람 앞에 서는 일'
    },
    '丁': {
      symbol: '등불', short: '어두운 방을 밝히는 등불',
      lines: [
        '조용하지만 마음에 든 사람에게 깊이 비치는 빛이 있어요.',
        '직감이 좋고, 말보다 눈빛으로 마음을 먼저 읽어요.',
        '겉은 담담한데 속은 뜨거워서 오래 마음에 담아 둬요.'
      ],
      strength: '섬세한 직감, 한 사람을 끝까지 보는 마음',
      caution: '혼자 삭히면 불씨가 커져요. 작은 말이라도 꺼내 놓으세요.',
      fit: '콘텐츠 기획, 상담, 편집, 손끝으로 만드는 일'
    },
    '戊': {
      symbol: '큰 산', short: '자리를 지키며 사람을 품는 산',
      lines: [
        '중심이 단단해서 어수선한 자리도 금세 가라앉혀요.',
        '믿음직해서 사람들이 기대고 찾아와요.',
        '다만 변화 앞에서 몸이 먼저 굳는 날이 있어요.'
      ],
      strength: '흔들리지 않는 안정감, 맡은 일을 지키는 힘',
      caution: '바꿔야 할 때도 버티는 게 미덕은 아니에요.',
      fit: '운영, 관리, 유통, 사람을 돌보는 일'
    },
    '己': {
      symbol: '밭', short: '씨앗을 품어 키우는 기름진 흙',
      lines: [
        '사람의 장점을 알아보고 키워 주는 데 능해요.',
        '현실을 잘 챙기고, 살림이 야무져요.',
        '속마음을 잘 안 보여서 오해를 살 때가 있어요.'
      ],
      strength: '키워 주는 힘, 생활을 챙기는 현실감각',
      caution: '참다가 한 번에 터지면 관계가 크게 흔들려요.',
      fit: '교육, 브랜드 운영, 유통, 사람을 키우는 일'
    },
    '庚': {
      symbol: '무쇠', short: '필요한 순간 결을 끊는 칼',
      lines: [
        '옳고 그름이 분명하고 결정이 빨라요.',
        '말과 행동이 시원시원해 사람들이 믿고 따라요.',
        '다만 정면으로 부딪히는 화법이 상처를 남길 때가 있어요.'
      ],
      strength: '결단, 정의감, 빠른 실행',
      caution: '한 번 더 감싸 안는 말이 사람을 남깁니다.',
      fit: '영업·개척, 계약, 제조, 구조를 세우는 일'
    },
    '辛': {
      symbol: '보석', short: '다듬어질수록 빛나는 보석',
      lines: [
        '감각이 예민하고, 좋고 나쁨을 빨리 알아차려요.',
        '겉은 차분한데 속은 섬세하고 자존심이 세요.',
        '정확하고 깔끔한 것을 좋아해요.'
      ],
      strength: '섬세한 안목, 정확함, 품위',
      caution: '혼자 다듬느라 스스로를 몰아붙이지 마세요.',
      fit: '디자인·패션, 편집, 기획, 감각이 필요한 일'
    },
    '壬': {
      symbol: '바다', short: '멀리 흐르며 모든 물을 받는 바다',
      lines: [
        '생각이 넓고 큰 그림을 그리는 걸 좋아해요.',
        '사람을 가리지 않고 받아 주는 포용력이 있어요.',
        '다만 벌이는 많은데 마무리가 밀릴 때가 있어요.'
      ],
      strength: '큰 그림, 포용력, 흐름을 읽는 감각',
      caution: '하고 싶은 걸 다 벌이면 몸이 먼저 지쳐요.',
      fit: '기획, 유통, 콘텐츠, 판을 키우는 일'
    },
    '癸': {
      symbol: '비', short: '조용히 스며들어 다 자라게 하는 비',
      lines: [
        '말없이 챙기고, 필요한 사람에게 정확히 닿아요.',
        '관찰이 세밀하고 배우는 속도가 빨라요.',
        '속에 생각이 많아 밤에 혼자 정리하는 시간이 필요해요.'
      ],
      strength: '섬세한 배려, 빨아들이는 학습력',
      caution: '남의 감정을 다 받아 담으면 금세 지쳐요.',
      fit: '연구·기획, 글쓰기, 상담, 교육'
    }
  };

  var CAT_KEYWORD = {
    '비겁': { word: '나를 세우는', need: '내 이름으로 시작하는 일', risk: '사람과의 비교' },
    '식상': { word: '드러내는', need: '말하고 만들고 팔아 보는 일', risk: '말이 앞서는 일' },
    '재성': { word: '거두는', need: '돈이 되는 결정을 미루지 않는 일', risk: '욕심이 앞서는 일' },
    '관성': { word: '자리를 잡는', need: '책임을 지고 이름을 올리는 일', risk: '무리한 약속' },
    '인성': { word: '채우는', need: '배우고 정리하고 쉬는 일', risk: '생각만 늘리는 일' }
  };

  // ── 만세력 ───────────────────────────────────────────────
  function toSolar(inp) {
    var h = (inp.hour === null || inp.hour === undefined) ? 12 : inp.hour;
    if (inp.calendar === 'lunar') {
      var lm = inp.leap ? -inp.m : inp.m;
      var lunar = Lunar.fromYmdHms(inp.y, lm, inp.d, h, 0, 0);
      return { solar: lunar.getSolar(), lunar: lunar };
    }
    var s = Solar.fromYmdHms(inp.y, inp.m, inp.d, h, 0, 0);
    return { solar: s, lunar: s.getLunar() };
  }

  function validDate(inp) {
    try {
      var r = toSolar(inp);
      var so = r.solar;
      if (so.getYear() !== inp.y) return false;
      if (inp.calendar !== 'lunar' && (so.getMonth() !== inp.m || so.getDay() !== inp.d)) return false;
      return true;
    } catch (e) { return false; }
  }

  function pillarsOf(inp) {
    var r = toSolar(inp);
    var ec = r.lunar.getEightChar();
    ec.setSect(2);
    var known = !(inp.hour === null || inp.hour === undefined);
    var p = [
      { key: '년주', gz: ec.getYear() },
      { key: '월주', gz: ec.getMonth() },
      { key: '일주', gz: ec.getDay() }
    ];
    if (known) p.push({ key: '시주', gz: ec.getTime() });
    p.forEach(function (x) {
      x.gan = x.gz.charAt(0); x.zhi = x.gz.charAt(1);
      x.ganElem = STEM_ELEM[x.gan]; x.zhiElem = ZHI_ELEM[x.zhi];
      x.ganKo = STEM_KO[x.gan]; x.zhiKo = ZHI_KO[x.zhi];
    });
    return { ec: ec, pillars: p, known: known, solar: r.solar, lunar: r.lunar };
  }

  function elementWeights(pillars) {
    var w = { '목': 0, '화': 0, '토': 0, '금': 0, '수': 0 };
    pillars.forEach(function (p) {
      w[p.ganElem] += 1;
      var hid = LunarUtil.ZHI_HIDE_GAN[p.zhi];
      var ws = HIDE_W[hid.length];
      hid.forEach(function (g, i) { w[STEM_ELEM[g]] += ws[i]; });
    });
    var total = 0; ELEMS.forEach(function (e) { total += w[e]; });
    var pct = {};
    ELEMS.forEach(function (e) { pct[e] = total ? (w[e] / total) * 100 : 0; });
    return { raw: w, total: total, pct: pct };
  }

  function strengthOf(pillars, ew) {
    var dayGan = pillars[2].gan;
    var de = STEM_ELEM[dayGan];
    // 나를 생하는 오행 찾기
    var producer = null;
    ELEMS.forEach(function (e) { if (next(e) === de) producer = e; });
    var support = ew.pct[de] + ew.pct[producer];
    // 월지 득령 여부
    var monthElem = pillars[1].zhiElem;
    var deukryeong = (monthElem === de || monthElem === producer);
    var level = support >= 62 ? '아주 센' : support >= 48 ? '센' : support >= 36 ? '고른' : '약한';
    return { support: support, level: level, own: de, producer: producer, deukryeong: deukryeong };
  }

  function favorOf(level) {
    // 신강하면 쓰는 기운(식상·재성·관성), 신약하면 돕는 기운(인성·비겁)이 이롭다
    var strong = (level !== '약한');
    return strong
      ? { good: ['식상', '재성', '관성'], bad: ['비겁', '인성'], label: '밖으로 쓰는 쪽이 이로워요' }
      : { good: ['인성', '비겁'], bad: ['식상', '재성', '관성'], label: '채워 주는 쪽이 이로워요' };
  }

  function catIsGood(cat, favor) { return favor.good.indexOf(cat) >= 0; }

  // ── 오늘의 운세 ──────────────────────────────────────────
  function todayInfo(dayGan, gender, favor) {
    var now = new Date();
    var s = Solar.fromYmdHms(now.getFullYear(), now.getMonth() + 1, now.getDate(), 12, 0, 0);
    var lunar = s.getLunar();
    var gz = lunar.getDayInGanZhiExact2 ? lunar.getDayInGanZhiExact2() : lunar.getDayInGanZhi();
    var gan = gz.charAt(0), zhi = gz.charAt(1);
    var ss = shishen(dayGan, gan), cat = category(ss);
    var good = catIsGood(cat, favor);
    var head = {
      '비겁': '내 편이 늘어나는 날',
      '식상': '말과 손이 잘 풀리는 날',
      '재성': '돈 냄새가 나는 날',
      '관성': '해야 할 일이 먼저 보이는 날',
      '인성': '배움과 정리가 잘 되는 날'
    }[cat];
    var money = {
      '비겁': good ? '동업·나눔 자리에서 이득이 있어요. 크게 걸지는 마세요.' : '경쟁이 붙어 지출이 새기 쉬워요. 오늘 결제는 한 번 미뤄 보세요.',
      '식상': good ? '아이디어를 바로 팔아 보기 좋아요. 작은 판매·제안에 힘이 붙어요.' : '말이 앞서 지출이 늘 수 있어요. 금액은 눈으로 확인하세요.',
      '재성': good ? '들어오는 길이 열려요. 미뤄 둔 정산·청구를 오늘 끝내면 좋습니다.' : '돈이 오가도 남는 게 적어요. 큰 지출은 내일로.',
      '관성': good ? '책임을 지면 그만큼 대가가 따라와요. 공식 절차가 유리해요.' : '관리비·세금처럼 피할 수 없는 지출이 보여요.',
      '인성': good ? '공부·자격에 돈을 쓸수록 남아요. 자료를 모아 두세요.' : '생각만 늘고 수입은 더뎌요. 지출은 줄이고 쉬어 가세요.'
    }[cat];
    var work = {
      '비겁': good ? '함께하는 일이 빨라요. 역할을 먼저 나누세요.' : '같은 일을 두 번 하기 쉬워요. 확인 한 번 더.',
      '식상': good ? '기획·발표·판매에 물이 올라요. 오늘 하나를 세상에 내놓으세요.' : '말실수가 생기기 쉬워요. 보내기 전에 읽어 보세요.',
      '재성': good ? '실적이 숫자로 남아요. 계약·견적에 좋은 날.' : '일이 많아도 성과가 늦어요. 우선순위만 세워 두세요.',
      '관성': good ? '상사·거래처와의 자리가 좋아요. 정식으로 요청하세요.' : '압박이 세게 느껴져요. 오늘은 지키는 데 집중.',
      '인성': good ? '배우고 정리하기 좋아요. 미뤄 둔 서류·공부를 꺼내세요.' : '머리가 무거워요. 결정은 하나만.'
    }[cat];
    var love = {
      '비겁': good ? '친구 같은 편안함이 매력이에요.' : '자존심 싸움은 피하세요.',
      '식상': good ? '표현이 통해요. 먼저 연락해 보세요.' : '농담이 오해가 될 수 있어요.',
      '재성': good ? '만남에 좋은 날이에요. 실제로 약속을 잡으세요.' : '마음이 급해져요. 한 걸음 천천히.',
      '관성': good ? '진지한 관계에 힘이 붙어요. 소개·상견례 자리 좋아요.' : '상대가 무겁게 느껴질 수 있어요. 가볍게 안부만.',
      '인성': girl(gender) ? '조용한 대화가 마음을 움직여요.' : '혼자만의 시간도 괜찮아요.'
    }[cat];
    var week = ['일', '월', '화', '수', '목', '금', '토'][now.getDay()];
    var dateKo = (now.getMonth() + 1) + '월 ' + now.getDate() + '일 ' + week + '요일';
    return { date: s.toYmd ? s.toYmd() : (now.getFullYear() + '-' + (now.getMonth() + 1) + '-' + now.getDate()), dateKo: dateKo, gz: gz, gzKo: STEM_KO[gz.charAt(0)] + ZHI_KO[gz.charAt(1)] + '(' + gz + ')', ss: ss, cat: cat, good: good, head: head, money: money, work: work, love: love };
  }
  function girl(g) { return g === 'f'; }

  // ── 2027년 ───────────────────────────────────────────────
  function yearInfo(dayGan, profile, favor) {
    var y = 2027;
    var s = Solar.fromYmdHms(y, 6, 1, 12, 0, 0);
    var lunar = s.getLunar();
    var gz = lunar.getYearInGanZhiExact();
    var gan = gz.charAt(0), zhi = gz.charAt(1);
    var ss = shishen(dayGan, gan), cat = category(ss);
    var good = catIsGood(cat, favor);
    var natalZhi = profile.pillars[2].zhi;
    var rel = zhiRelation(natalZhi, zhi);
    var kw = CAT_KEYWORD[cat];
    var keywords = [
      { word: kw.word + ' 해', text: kw.need + '에 힘이 붙습니다.' },
      { word: good ? '밀어도 되는 해' : '아껴야 하는 해', text: good ? '지금 기운이 내 편이라, 벌이기보다는 밀고 나가도 좋은 때예요.' : '기운을 아껴야 하는 해예요. 새 일을 벌이기보다 하나를 끝내는 게 이득입니다.' },
      { word: rel.word, text: rel.text }
    ];
    return { year: y, gz: gz, gan: gan, zhi: zhi, ganKo: STEM_KO[gan], zhiKo: ZHI_KO[zhi], ss: ss, cat: cat, good: good, keywords: keywords };
  }

  var CHUNG = { '子': '午', '午': '子', '丑': '未', '未': '丑', '寅': '申', '申': '寅', '卯': '酉', '酉': '卯', '辰': '戌', '戌': '辰', '巳': '亥', '亥': '巳' };
  var HAP = { '子': '丑', '丑': '子', '寅': '亥', '亥': '寅', '卯': '戌', '戌': '卯', '辰': '酉', '酉': '辰', '巳': '申', '申': '巳', '午': '未', '未': '午' };
  var SAMHAP = [{ '申': 1, '子': 1, '辰': 1 }, { '亥': 1, '卯': 1, '未': 1 }, { '寅': 1, '午': 1, '戌': 1 }, { '巳': 1, '酉': 1, '丑': 1 }];

  function zhiRelation(a, b) {
    if (CHUNG[a] === b) return { word: '크게 흔들리는 자리', text: '올해 들어오는 ' + ZHI_KO[b] + ' 기운이 내 일주와 정면으로 부딪혀요(충). 이사·이직·관계 변화처럼 판이 바뀌는 일이 생기기 쉬우니, 결정은 서두르지 말고 두 번 확인하세요.' };
    if (HAP[a] === b) return { word: '사람이 붙는 자리', text: '올해 기운이 내 일주와 잘 맞물려요(합). 일이든 사람이든 맺어지는 일이 생기기 좋으니, 인연이 보이면 먼저 손을 내미세요.' };
    for (var i = 0; i < SAMHAP.length; i++) { if (SAMHAP[i][a] && SAMHAP[i][b]) return { word: '함께 커지는 자리', text: '올해 기운이 내 일주와 한 편을 이뤄요(삼합의 기운). 혼자보다 여럿이 모일 때 일이 커지니, 팀·모임·공동 작업이 유리합니다.' }; }
    return { word: '차분히 쌓는 자리', text: '올해 기운이 내 일주와 부딪히지도 엉키지도 않아요. 큰 변화보다 쌓는 해로 보시면 좋습니다. 매달 하나씩 남기는 습관이 1년 뒤 큰 차이를 만듭니다.' };
  }

  // ── 2027 월별 상세 ───────────────────────────────────────
  // 영역별 문장 은행 — 같은 달에 재물·일·마음 글이 겹치지 않도록 따로 둔다.
  var MONEY_TXT = {
    '재성': {
      hi: ['들어오는 돈이 보이는 달이에요. 미뤄 둔 정산·청구·판매를 끝내면 실제로 남습니다.', '거래와 계약에 물이 올라요. 견적은 두 개 이상 받아 비교하세요.', '팔수록 남는 달이에요. 재고와 원가를 먼저 정리하면 같은 판매에도 이익이 커집니다.'],
      mid: ['돈이 오가도 손에 남는 건 적어요. 큰 결제는 다음 달로 미루세요.', '성과가 숫자로 드러나기 시작해요. 작은 목표를 하나씩 끝내세요.', '실속은 중간이에요. 버는 것보다 새는 돈을 막는 데 집중하세요.']
    },
    '식상': {
      hi: ['아이디어를 바로 팔아 보기 좋아요. 작은 판매·제안에 힘이 붙습니다.', '만든 것을 내놓으면 반응이 와요. 값부터 붙여 보세요.', '재능이 돈이 되는 달이에요. 잘하는 일을 상품으로 만들어 보세요.'],
      mid: ['말은 많은데 결제로 이어지긴 어려워요. 결론을 짧게 하세요.', '씨앗을 뿌리는 달이에요. 당장의 수입보다 다음 달을 보세요.', '지출이 늘기 쉬워요. 재료비·광고비를 미리 정해 두세요.']
    },
    '비겁': {
      hi: ['내 몫이 커지는 달이에요. 함께한 일에는 정당한 값을 요구하세요.', '사람을 통해 돈이 들어와요. 소개와 연결이 곧 매출입니다.', '내 이름으로 버는 돈이 늘어요. 작은 판매라도 내 것으로 만드세요.'],
      mid: ['경쟁이 붙어 지출이 새기 쉬워요. 보증과 동업은 피하세요.', '쓰는 돈이 많아요. 나눌 것은 나누되 한도는 정하세요.', '같은 값에 여러 번 쓰지 마세요. 비교하고 사세요.']
    },
    '관성': {
      hi: ['책임을 지면 그만큼 대가가 따라와요. 공식 절차가 유리합니다.', '관리비·세금처럼 정해진 돈은 이 달에 정리하면 마음이 가벼워요.', '자리를 잡으면 수입도 안정돼요. 장기 계약을 검토해 보세요.'],
      mid: ['의무 지출이 눈에 띄어요. 새 지출은 미루세요.', '수입은 그대로인데 일만 늘어요. 지키는 쪽이 이득입니다.', '큰 결정은 다음 달로. 이번엔 확인만 하세요.'],
      lo: ['지출과 의무가 겹치는 달이에요. 카드값·관리비를 미리 확인하세요.', '돈이 묶이기 쉬워요. 묶인 돈의 날짜를 적어 두세요.', '예상 밖 청구서가 올 수 있어요. 통장에 여유를 남기세요.']
    },
    '인성': {
      hi: ['공부·자격에 쓴 돈이 남는 달이에요. 자료와 강의를 모아 두세요.', '도움과 정보가 들어와요. 필요한 조언을 구하면 길이 보입니다.', '큰 지출보다 채우는 지출이 좋아요. 꼭 필요한 것만 사세요.'],
      mid: ['생각만 늘고 수입은 더뎌요. 지출을 줄이고 쉬어 가세요.', '정보를 모으는 달이에요. 결제는 다음 달로 미루세요.', '작은 도움은 오지만 큰돈은 어려워요. 현금을 지키세요.']
    }
  };
  var WORK_TXT = {
    '재성': {
      hi: ['실적이 숫자로 남아요. 계약·견적·정산을 이 달에 모으세요.', '일한 만큼 대가를 받기 좋은 달이에요. 값과 조건을 분명히 하세요.', '거래처와의 자리가 좋아요. 미뤄 둔 제안을 꺼내세요.'],
      mid: ['일은 많지만 성과는 늦어요. 순서만 정해 두세요.', '현실적인 일이 늘어요. 하나를 끝내면 다음이 열립니다.', '협상은 다음 달이 나아요. 이번엔 준비만 하세요.']
    },
    '식상': {
      hi: ['기획·발표·판매에 물이 올라요. 하나를 세상에 내놓으세요.', '손이 잘 풀려요. 밀린 작업을 이 달에 끝내면 성과가 남습니다.', '새 시도를 해도 좋은 달이에요. 반응을 보고 다음을 정하세요.'],
      mid: ['하려는 마음은 큰데 결과가 늦어요. 하나만 골라 끝까지 가세요.', '새 일을 벌이기보다 하던 일을 다듬기 좋아요.', '말이 앞서기 쉬워요. 보내기 전에 한 번 더 읽으세요.']
    },
    '비겁': {
      hi: ['내 주장을 펴도 먹히는 달이에요. 요청과 협상 자리를 잡으세요.', '동료와 힘을 합치면 일이 빨라요. 역할을 먼저 나누세요.', '내 실력을 보여 줄 자리가 와요. 나서 보세요.'],
      mid: ['같은 자리에서 서로 비슷한 일을 해요. 역할을 먼저 나눠 두세요.', '기운을 나눠 쓰느라 진도가 느려요. 하나에 집중하세요.', '비교가 스트레스가 돼요. 내 속도로 가세요.']
    },
    '관성': {
      hi: ['자리를 잡는 달이에요. 이직·계약·공식 요청에 좋습니다.', '책임이 늘지만 그만큼 대가가 따라와요. 맡은 일을 끝까지 지키세요.', '심사·신고·서류를 이 달에 끝내면 다음이 편해집니다.'],
      mid: ['해야 할 일에 눌려 지칠 수 있어요. 순서를 정하고 남의 몫은 넘기세요.', '압박이 세게 느껴져요. 결정은 하나로 줄이세요.', '평범하게 지나가는 달이에요. 조용히 맡은 일을 지키면 다음이 좋아집니다.'],
      lo: ['일이 꼬이기 쉬워요. 계약서는 문장 하나까지 확인하세요.', '몸이 먼저 신호를 보내요. 잠과 식사를 지키는 게 최선입니다.', '큰 결정은 피하고 벌인 일을 줄이세요.']
    },
    '인성': {
      hi: ['배우고 정리하기 좋은 달이에요. 서류·공부를 끝내면 남습니다.', '도와주는 사람이 나타나요. 부탁을 미루지 마세요.', '쉬어 가도 되는 달이에요. 회복하면 다음 흐름을 받을 힘이 생깁니다.'],
      mid: ['머리가 무거워요. 결정은 하나만 하세요.', '생각이 많아 실행이 늦어요. 오늘 할 일을 한 줄로 줄이세요.', '미루던 서류 하나만 처리해도 충분합니다.']
    }
  };
  var LOVE_TXT = {
    '재성': {
      hi: ['만남과 약속에 좋은 달이에요. 마음에 둔 사람이 있으면 실제 자리를 잡으세요.', '만나면 진도가 나요. 연락보다 약속이 낫습니다.', '관계에 현실이 붙는 달이에요. 함께 쓸 시간과 돈을 정해 보세요.'],
      mid: ['마음은 급한데 상대는 느려요. 한 걸음씩 다가가세요.', '표현이 부족하면 오해가 생겨요. 짧게라도 말하세요.', '생활이 바빠 마음이 밀려요. 안부만 남겨도 좋습니다.']
    },
    '관성': {
      hi: ['진지한 관계로 가는 달이에요. 소개·상견례 자리가 좋습니다.', '관계에 이름이 붙는 달이에요. 약속을 분명히 하세요.', '책임 있는 만남이 좋아요. 가벼운 자리보다 한 사람입니다.'],
      mid: ['상대가 무겁게 느껴질 수 있어요. 기대를 조금 낮추세요.', '규칙과 기대가 부딪혀요. 서로의 선을 확인하세요.', '조급해하지 마세요. 다음 달에 답이 옵니다.']
    },
    '식상': {
      hi: ['표현이 통하는 달이에요. 먼저 말을 걸면 반응이 옵니다.', '웃음이 무기가 돼요. 만나서 이야기하세요.', '솔직한 말이 마음을 움직여요. 다만 상처는 남기지 마세요.'],
      mid: ['농담이 오해가 되기 쉬워요. 말끝을 부드럽게 하세요.', '말이 앞서 실수가 생겨요. 한 번 더 생각하고 꺼내세요.', '표현은 좋은데 타이밍이 아쉬워요. 조금 기다리세요.']
    },
    '비겁': {
      hi: ['친구 같은 편안함이 매력이 돼요. 소개 자리도 나쁘지 않습니다.', '함께 어울리는 자리에서 인연이 보여요.', '내 편이 늘어나는 달이에요. 오래된 인연이 다시 닿습니다.'],
      mid: ['자존심 싸움은 피하세요. 이기는 대화가 남는 게 없습니다.', '비슷한 사람이 겹쳐요. 한 사람을 고르세요.', '혼자 있는 시간이 필요해요. 조급해하지 마세요.']
    },
    '인성': {
      hi: ['조용한 대화가 마음을 움직여요. 오래 본 사람과 깊어집니다.', '말보다 배려가 통해요. 작은 것을 챙겨 주세요.', '이해받는 느낌이 드는 달이에요. 천천히 가까워지세요.'],
      mid: ['혼자만의 시간도 괜찮아요. 서두르지 마세요.', '마음이 무거워 표현이 줄어요. 안부만 전하세요.', '생각이 많아 판단이 늦어요. 다음 달에 결정하세요.']
    }
  };
  function bankPick(bank, cat, k, seed) {
    var b = bank[cat] || bank['인성'];
    var arr = (k >= 3.5 && b.hi) ? b.hi : (k <= 2 && b.lo ? b.lo : (b.mid || b.hi));
    if (!arr || !arr.length) arr = b.hi || [''];
    return arr[seed % arr.length];
  }

  function monthly2027(dayGan, gender, favor, profile) {
    var out = [];
    for (var m = 1; m <= 12; m++) {
      var s = Solar.fromYmdHms(2027, m, 15, 12, 0, 0).getLunar();
      var gz = s.getMonthInGanZhiExact();
      var gan = gz.charAt(0), zhi = gz.charAt(1);
      var ss = shishen(dayGan, gan), cat = category(ss);
      var elemGood = favor.good.indexOf(cat) >= 0;
      var branchGood = (function () {
        // 월지 오행이 내게 이로운지 (내가 생하는·극하는·나를 극하는 = 쓰는 기운)
        var e = ZHI_ELEM[zhi], de = STEM_ELEM[dayGan];
        var catOfElem = (e === de) ? '비겁' : (next(de) === e ? '식상' : (ctrl(de) === e ? '재성' : (ctrl(e) === de ? '관성' : '인성')));
        return favor.good.indexOf(catOfElem) >= 0;
      })();
      function score(kind) {
        var base = 3;
        if (kind === 'money') {
          if (cat === '재성') base += 1.4; else if (cat === '식상') base += 0.9; else if (cat === '관성') base += 0.1; else if (cat === '비겁') base -= 0.7; else base += 0.2;
        } else if (kind === 'work') {
          if (cat === '관성') base += 1.4; else if (cat === '인성') base += 1.1; else if (cat === '식상') base += 0.5; else if (cat === '재성') base += 0.3; else base -= 0.2;
        } else {
          if (gender === 'f') { if (cat === '관성') base += 1.5; else if (cat === '재성') base += 0.4; else if (cat === '식상') base += 0.4; else if (cat === '비겁') base -= 0.4; }
          else { if (cat === '재성') base += 1.5; else if (cat === '관성') base += 0.4; else if (cat === '식상') base += 0.5; else if (cat === '비겁') base -= 0.3; }
        }
        base += (elemGood ? 0.6 : -0.5) + (branchGood ? 0.3 : -0.3);
        var v = Math.round(base * 2) / 2;
        return Math.max(1, Math.min(5, v));
      }
      var seedM = m + (cat.charCodeAt(0) % 3);
      function pick(bank, k, seed) { return bankPick(bank, cat, k, seed); }
      var money = score('money'), work = score('work'), love = score('love');
      out.push({
        month: m, gz: gz, gan: gan, zhi: zhi, ganKo: STEM_KO[gan], zhiKo: ZHI_KO[zhi],
        ss: ss, cat: cat, money: money, work: work, love: love,
        moneyText: pick(MONEY_TXT, money, seedM), workText: pick(WORK_TXT, work, seedM + 1),
        loveText: pick(LOVE_TXT, love, seedM + 2),
        head: ss + '(' + CAT_MEAN[cat].split('—')[0].trim() + ')'
      });
    }
    return out;
  }

  // ── 평생 리포트 ──────────────────────────────────────────
  function lifeReport(inp, facts) {
    var dayGan = facts.pillars[2].gan;
    var t = STEM_TEXT[dayGan];
    var st = facts.strength, favor = facts.favor;
    var catCount = { '비겁': 0, '식상': 0, '재성': 0, '관성': 0, '인성': 0 };
    var de0 = STEM_ELEM[dayGan];
    function catOfElem(e) {
      if (e === de0) return '비겁';
      if (next(de0) === e) return '식상';
      if (ctrl(de0) === e) return '재성';
      if (ctrl(e) === de0) return '관성';
      return '인성';
    }
    facts.pillars.forEach(function (p, i) {
      if (i !== 2) catCount[category(shishen(dayGan, p.gan))] += 1; // 일간은 나 자신이라 뺀다
      catCount[catOfElem(p.zhiElem)] += 1;
    });
    var topCat = Object.keys(catCount).sort(function (a, b) { return catCount[b] - catCount[a]; })[0];
    // 대운
    var daYun = [];
    try {
      var ec = facts.ec;
      var yun = ec.getYun(inp.gender === 'm' ? 1 : 0);
      var list = yun.getDaYun(9);
      for (var i = 1; i < list.length; i++) {
        var d = list[i];
        var gz = d.getGanZhi();
        if (!gz) continue;
        var ss = shishen(dayGan, gz.charAt(0)), cat = category(ss);
        var good = catIsGood(cat, favor);
        daYun.push({
          from: d.getStartYear(), to: d.getEndYear(), age: d.getStartAge(),
          gz: gz, gan: gz.charAt(0), zhi: gz.charAt(1), ss: ss, cat: cat, good: good,
          text: (good ? '내 편이 되는 흐름' : '힘을 빼야 하는 흐름') + ' — ' + CAT_KEYWORD[cat].need + ' 쪽이 열립니다.'
        });
      }
    } catch (e) { }
    // 재성·관성 총량
    var wealthPct = 0;
    ELEMS.forEach(function (e) { if (ctrl(STEM_ELEM[dayGan]) === e) wealthPct += facts.elements.pct[e]; });
    var officerElem = null; ELEMS.forEach(function (e) { if (ctrl(e) === STEM_ELEM[dayGan]) officerElem = e; });
    var officerPct = facts.elements.pct[officerElem];
    var years = [];
    for (var y = 2027; y <= 2031; y++) {
      var lz = Solar.fromYmdHms(y, 6, 1, 12, 0, 0).getLunar().getYearInGanZhiExact();
      var ss2 = shishen(dayGan, lz.charAt(0)), c2 = category(ss2);
      years.push({ year: y, gz: lz, ss: ss2, cat: c2, good: catIsGood(c2, favor), keyword: CAT_KEYWORD[c2].word + ' 해' });
    }
    return {
      dayText: t, topCat: topCat, catCount: catCount, daYun: daYun, wealthPct: wealthPct, officerPct: officerPct, officerElem: officerElem, years: years,
      wealthLine: (wealthPct >= 22 && st.level === '약한') ? '재물 기운은 많지만 내 기운이 약한 편이에요. 벌이는 재주보다 챙기는 힘이 중요하니, 혼자 다 하지 말고 손을 빌리세요.'
        : wealthPct >= 22 ? '재물 그릇이 큰 편이에요. 돈이 들어오는 길이 여럿이라 관리만 하면 모입니다.'
        : wealthPct >= 12 ? '재물은 꾸준히 모으는 쪽이 맞아요. 한 번에 크게 벌기보다 매달 남기는 구조를 만드세요.'
          : '재물 기운이 얇아요. 돈은 벌기보다 지키는 쪽으로 설계하고, 큰 투자·보증은 피하는 게 좋습니다.',
      workLine: '일할 때는 ' + t.fit + ' 쪽이 잘 맞아요. ' + ({
        '식상': '만들고 보여 주는 일에서 특히 빛납니다.',
        '재성': '값을 매기고 거래하는 일에서 성과가 납니다.',
        '관성': '책임과 자리를 맡는 일에서 인정받습니다.',
        '인성': '배우고 정리하는 일에서 강합니다.',
        '비겁': '내 이름을 걸고 시작하는 일에서 힘이 납니다.'
      }[topCat] || ''),
      loveLine: inp.gender === 'f'
        ? (officerPct >= 15 ? '배우자 자리(관성)가 든든해요. 진지한 관계로 가는 힘이 있고, 함께 세우는 결혼이 맞습니다.' : '배우자 자리(관성)가 얇아요. 관계에서 내가 먼저 기준을 세우고, 급하게 정하지 않는 게 좋습니다.')
        : (wealthPct >= 15 ? '배우자 자리(재성)가 든든해요. 생활을 함께 꾸리는 결혼이 맞습니다.' : '배우자 자리(재성)가 얇아요. 마음을 자주 표현하는 쪽이 관계가 길어집니다.'),
      healthLine: (function () {
        var maxE = ELEMS.slice().sort(function (a, b) { return facts.elements.pct[b] - facts.elements.pct[a]; })[0];
        var minE = ELEMS.slice().sort(function (a, b) { return facts.elements.pct[a] - facts.elements.pct[b]; })[0];
        return '기운이 가장 센 ' + maxE + '(' + ELEM_BODY[maxE] + ')가 과해지기 쉬워요. ' + minE + '(' + ELEM_BODY[minE] + ')가 얇으니 그쪽을 챙기면 균형이 잡힙니다.';
      })()
    };
  }

  // ── 열람 코드 ────────────────────────────────────────────
  var SECRET = 'SAJU-CHEOB-2026-';
  function hash32(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h >>> 0;
  }
  function profileKey(inp) {
    return [inp.y, inp.m, inp.d, (inp.hour === null || inp.hour === undefined) ? 'X' : inp.hour, inp.gender, inp.calendar === 'lunar' ? (inp.leap ? 'L2' : 'L1') : 'S'].join('-');
  }
  function orderCode(inp, product) {
    var h = hash32(SECRET + profileKey(inp) + '|' + product);
    var s = h.toString(36).toUpperCase();
    while (s.length < 8) s = '0' + s;
    s = s.slice(0, 8);
    return s.slice(0, 4) + '-' + s.slice(4);
  }
  function checkCode(inp, product, code) {
    if (!code) return false;
    var norm = String(code).toUpperCase().replace(/[^0-9A-Z]/g, '');
    return norm === orderCode(inp, product).replace('-', '');
  }

  // ── 종합 ────────────────────────────────────────────────
  function analyze(inp) {
    var pr = pillarsOf(inp);
    var pillars = pr.pillars;
    var ew = elementWeights(pillars);
    var dayGan = pillars[2].gan, dayZhi = pillars[2].zhi;
    var st = strengthOf(pillars, ew);
    var favor = favorOf(st.level);
    var shiList = pillars.map(function (p, i) { return { key: p.key, ss: i === 2 ? '일간' : shishen(dayGan, p.gan) }; });
    var hapchung = [];
    (function () {
      var z = pillars.map(function (p) { return p.zhi; });
      for (var i = 0; i < z.length; i++) for (var j = i + 1; j < z.length; j++) {
        if (CHUNG[z[i]] === z[j]) hapchung.push(ZHI_KO[z[i]] + ZHI_KO[z[j]] + ' 충');
        else if (HAP[z[i]] === z[j]) hapchung.push(ZHI_KO[z[i]] + ZHI_KO[z[j]] + ' 합');
      }
    })();
    var facts = {
      input: inp,
      profileKey: profileKey(inp),
      solar: pr.solar.toYmd(),
      lunarText: (pr.lunar.getYear() + '년 ' + Math.abs(pr.lunar.getMonth()) + '월 ' + pr.lunar.getDay() + '일' + (pr.lunar.getMonth() < 0 ? ' (윤달)' : '')),
      timeKnown: pr.known,
      pillars: pillars,
      shiList: shiList,
      elements: ew,
      dayGan: dayGan, dayZhi: dayZhi,
      dayKo: STEM_KO[dayGan], dayElem: STEM_ELEM[dayGan],
      yinYang: isYang(dayGan) ? '양' : '음',
      shengxiao: pr.lunar.getYearShengXiao(),
      shengxiaoKo: (SHENGXIAO_KO[pr.lunar.getYearShengXiao()] || pr.lunar.getYearShengXiao()) + '띠',
      naYin: { year: pr.ec.getYearNaYin(), month: pr.ec.getMonthNaYin(), day: pr.ec.getDayNaYin(), time: pr.known ? pr.ec.getTimeNaYin() : '' },
      strength: st, favor: favor,
      hapchung: hapchung,
      ec: pr.ec
    };
    facts.stemText = STEM_TEXT[dayGan];
    facts.elemRank = ELEMS.slice().sort(function (a, b) { return ew.pct[b] - ew.pct[a]; });
    facts.today = todayInfo(dayGan, inp.gender, favor);
    facts.year2027 = yearInfo(dayGan, facts, favor);
    facts.elemLine = (function () {
      var most = facts.elemRank[0], few = facts.elemRank[4];
      var missing = ELEMS.filter(function (e) { return ew.pct[e] < 5; });
      var s = most + '(' + Math.round(ew.pct[most]) + '%)' + josa(most, '이') + ' 가장 많고 ' + few + '(' + Math.round(ew.pct[few]) + '%)' + josa(few, '이') + ' 가장 적어요. ';
      if (missing.length) s += missing.join('·') + ' 기운이 거의 없어요. ';
      s += most + '의 ' + ELEM_MEANING[most] + ' 쪽으로 힘이 쏠리니, ' + few + '의 ' + ELEM_MEANING[few] + josa(ELEM_MEANING[few], '을') + ' 의식적으로 채우면 균형이 잡힙니다.';
      return s;
    })();
    return facts;
  }

  function analyze2027(facts) {
    return monthly2027(facts.dayGan, facts.input.gender, facts.favor, facts);
  }
  function analyzeLife(facts) { return lifeReport(facts.input, facts); }

  var SAJU = {
    STEMS: STEMS, ELEMS: ELEMS, ELEM_HANJA: ELEM_HANJA, ELEM_MEANING: ELEM_MEANING, STEM_KO: STEM_KO, ZHI_KO: ZHI_KO,
    CAT_MEAN: CAT_MEAN, STEM_TEXT: STEM_TEXT, josa: josa,
    analyze: analyze, analyze2027: analyze2027, analyzeLife: analyzeLife,
    validDate: validDate, orderCode: orderCode, checkCode: checkCode, profileKey: profileKey,
    todayInfo: todayInfo, yearInfo: yearInfo, elementWeights: elementWeights, pillarsOf: pillarsOf
  };
  global.SAJU = SAJU;
  if (isNode) module.exports = SAJU;
})(typeof window !== 'undefined' ? window : globalThis);
