/**
 * 뜨개 발자국 도우미 스크립트
 * - 처음설정: 글쓰기 구글 폼을 만들어 이 시트에 연결하고, 유튜브 인기 영상 자동 모으기를 매일 돌게 예약해요.
 * - 유튜브인기영상모으기: 설정 탭의 검색어로 조회수 높은 영상을 찾아 '유튜브인기' 탭에 차곡차곡 쌓아요.
 * 웹 앱으로 배포할 필요가 없어요. (새 배포, 주소 변경 걱정 없음)
 */
const BOARDS = ['모임공지', '작품자랑', '함께뜨기', '질문', '나눔장터', '내보관함', '답글'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('뜨개 발자국')
    .addItem('처음 설정하기 (한 번만)', '처음설정')
    .addItem('유튜브 인기 영상 지금 모으기', '유튜브인기영상모으기')
    .addToUi();
}

function 처음설정() {
  const ss = SpreadsheetApp.getActive();
  const props = PropertiesService.getScriptProperties();
  let form;
  const savedId = props.getProperty('FORM_ID');
  if (savedId) {
    form = FormApp.openById(savedId);
  } else {
    form = FormApp.create('뜨개 발자국 글쓰기');
    form.setDescription('뜨개 발자국 홈페이지에 올라갈 글이에요. 올린 글은 1~2분 뒤 홈페이지에 보여요.\n전화번호 같은 개인정보는 적지 말고, 연락은 오픈채팅 링크를 남겨 주세요.');
    form.setConfirmationMessage('글이 등록됐어요! 1~2분 뒤 홈페이지를 새로고침해 보세요.');
    form.setShowLinkToRespondAgain(true);
    form.addListItem().setTitle('게시판').setChoiceValues(BOARDS).setRequired(true)
      .setHelpText('모임공지: 누구나 지역 모임을 알릴 수 있어요 / 작품자랑 / 함께뜨기(KAL·CAL) / 질문 / 나눔장터 / 내보관함(내 실·바늘 목록) / 답글');
    form.addTextItem().setTitle('닉네임').setRequired(true);
    form.addTextItem().setTitle('지역').setHelpText('예: 서울 마포, 부산 해운대. 모임공지는 꼭 적어 주세요.');
    form.addTextItem().setTitle('제목').setRequired(true);
    form.addParagraphTextItem().setTitle('내용').setRequired(true);
    form.addTextItem().setTitle('모임 일시').setHelpText('모임공지, 함께뜨기만. 예: 12월 20일(토) 오후 2시');
    form.addTextItem().setTitle('모임 장소').setHelpText('모임공지만. 예: 합정역 ○○카페');
    form.addTextItem().setTitle('사진·영상 링크').setHelpText('작품 사진은 인스타그램 게시물이나 유튜브 영상으로 올린 뒤 그 주소를 붙여 주세요. 구글 드라이브 공유 링크(링크가 있는 모든 사용자)도 돼요.');
    form.addTextItem().setTitle('사용한 실·도구·부자재').setHelpText('작품자랑, 함께뜨기. 예: 메리노 DK 3볼, 4.5mm 줄바늘');
    form.addListItem().setTitle('진행 상태')
      .setChoiceValues(['진행 중', '완성', '모집 중', '마감', '판매 중', '나눔 중', '거래 완료']);
    form.addTextItem().setTitle('가격·거래 방법').setHelpText('나눔장터만. 예: 1만원, 택배 / 무료 나눔, 직거래');
    form.addTextItem().setTitle('연락 방법').setHelpText('오픈채팅 링크 등');
    form.addTextItem().setTitle('답글 대상 글번호').setHelpText('답글일 때만. 홈페이지 글 위에 적힌 # 뒤의 숫자')
      .setValidation(FormApp.createTextValidation().requireNumber().build());
    form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
    props.setProperty('FORM_ID', form.getId());
    Utilities.sleep(3000);
  }
  SpreadsheetApp.flush();

  // 응답 탭 이름을 '글'로 바꾸고, 운영자용 '숨김' 칸 만들기
  let resp = ss.getSheetByName('글');
  if (!resp) {
    resp = ss.getSheets().find(s => {
      const u = s.getFormUrl();
      return u && u.indexOf(form.getId()) > -1;
    }) || ss.getSheets().find(s => s.getFormUrl());
    if (resp) resp.setName('글');
  }
  if (resp) {
    const lastCol = resp.getLastColumn();
    const head = resp.getRange(1, 1, 1, lastCol).getValues()[0];
    if (head.indexOf('숨김') < 0) resp.getRange(1, lastCol + 1).setValue('숨김');
    resp.setFrozenRows(1);
  }

  // 폼 주소를 설정 탭에 기록 (홈페이지가 읽어 가요)
  setSetting_(ss, '글쓰기폼', form.getPublishedUrl());
  const items = form.getItems();
  const boardItem = items.find(i => i.getTitle() === '게시판').asListItem();
  const targetItem = items.find(i => i.getTitle() === '답글 대상 글번호').asTextItem();
  BOARDS.forEach(b => {
    let r = form.createResponse().withItemResponse(boardItem.createResponse(b));
    if (b === '답글') r = r.withItemResponse(targetItem.createResponse('TARGETNO'));
    setSetting_(ss, '폼_' + b, r.toPrefilledUrl());
  });

  // 유튜브 인기 영상 탭 서식 + 매일 자동 실행 예약
  const yt = ss.getSheetByName('유튜브인기');
  yt.getRange('A:C').setNumberFormat('@');
  yt.getRange('E:H').setNumberFormat('@');
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === '유튜브인기영상모으기')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('유튜브인기영상모으기').timeBased().everyDays(1).atHour(5).create();

  let ytMsg = '';
  try { 유튜브인기영상모으기(); ytMsg = '유튜브 인기 영상도 처음으로 모았어요.'; }
  catch (e) { ytMsg = '유튜브 영상 모으기는 실패했어요: ' + e.message + '\n(서비스 + 에서 YouTube Data API v3를 추가했는지 확인해 주세요)'; }

  const msg = '설정 완료!\n글쓰기 폼: ' + form.getPublishedUrl() + '\n' + ytMsg;
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
}

function 유튜브인기영상모으기() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName('유튜브인기');
  const st = getSettings_(ss);
  const terms = String(st['유튜브검색어'] || '').split(',').map(s => s.trim()).filter(String);
  const per = Math.min(50, Math.max(1, parseInt(st['검색어당영상수'], 10) || 8));
  const minViews = parseInt(st['최소조회수'], 10) || 0;
  const today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');

  const data = sh.getDataRange().getValues();
  const rowOf = {};
  for (let i = 1; i < data.length; i++) if (data[i][0]) rowOf[String(data[i][0])] = i + 1;

  const termOf = {};
  terms.forEach(t => {
    const res = YouTube.Search.list('snippet', {
      q: t, type: 'video', order: 'viewCount', maxResults: per,
      regionCode: 'KR', relevanceLanguage: 'ko', safeSearch: 'strict', videoEmbeddable: 'true'
    });
    (res.items || []).forEach(it => { const id = it.id.videoId; if (id && !termOf[id]) termOf[id] = t; });
  });

  const ids = Array.from(new Set(Object.keys(termOf).concat(Object.keys(rowOf))));
  const fresh = [];
  for (let i = 0; i < ids.length; i += 50) {
    const r = YouTube.Videos.list('snippet,statistics', { id: ids.slice(i, i + 50).join(','), maxResults: 50 });
    (r.items || []).forEach(v => {
      const views = Number((v.statistics && v.statistics.viewCount) || 0);
      const info = [txt_(v.snippet.title), txt_(v.snippet.channelTitle), views, String(v.snippet.publishedAt || '').slice(0, 10)];
      if (rowOf[v.id]) {
        sh.getRange(rowOf[v.id], 2, 1, 4).setValues([info]); // 조회수 갱신
      } else if (views >= minViews) {
        fresh.push([v.id].concat(info, [termOf[v.id] || '', today, '']));
      }
    });
  }
  if (fresh.length) sh.getRange(sh.getLastRow() + 1, 1, fresh.length, 8).setValues(fresh);
  return fresh.length;
}

function getSettings_(ss) {
  const o = {};
  ss.getSheetByName('설정').getDataRange().getValues().forEach(r => { if (r[0]) o[String(r[0]).trim()] = r[1]; });
  return o;
}
function setSetting_(ss, key, value) {
  const sh = ss.getSheetByName('설정');
  const vals = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  for (let i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim() === key) { sh.getRange(i + 1, 2).setValue(value); return; }
  }
  sh.appendRow([key, value, '스크립트가 자동으로 채운 값']);
}
function txt_(s) { s = String(s || ''); return /^[=+\-@]/.test(s) ? "'" + s : s; }
