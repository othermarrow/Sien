// 仕事記録（スマホ版 PWA）。時計版（shigoto-watch）のボタンをそのまま画面にしたもの。
// 記録は端末の中（localStorage）だけに置き、「Excel にして送る」で .xlsx を作って、共有（Teams など）かダウンロードに出す。
'use strict'
const VERSION = '1.2.0'
const KEY = 'shigoto-pwa.v1'
const ALL = '（全体）'
const TARGET = '$TARGET'

// ---------- 組み込みのボタン（shigoto-watch/shared/items.js と同じ） ----------
const f = (t) => ({ t, flag: true })
const PARTS = ['頭', '顔', '目', '口', '首', '肩', '腕', '手', '指', '胸', '腹', '背中', '腰', '脚', '足']
const DEGREE = ['発赤', '擦過傷', '切り傷', '打撲', '腫れ', '出血', '内出血', '水疱', f('要受診')]
const HOW = ['叩く', '蹴る', '噛む', '抓る', '引っ掻く', '髪を引く', '押す', '頭突き', '物を投げる', 'その他']
// 公開するので、初期値は仮の記号。本物の記号は、設定の「利用者の記号」で入れる（端末の中だけに残る）
const DEFAULT_PERSONS = ['A1', 'B1']
const DEFAULT_CATS = [
  { name: '食事', tag: 'meal', steps: [['全量', '8割', '半分', '少量', '拒否', 'おかわり']] },
  { name: '排泄', steps: [['尿', '便', '尿と便'], ['トイレで', '介助あり', '失禁', '下痢', '便秘気味']] },
  { name: '入浴', steps: [['入浴', 'シャワー', '清拭', '拒否'], ['自力', '一部介助', '全介助']] },
  { name: '服薬', steps: [['朝', '昼', '夕', '眠前', '頓服'], ['済み', '拒否', '飲み込みにくい', '吐き出し']] },
  { name: '睡眠', steps: [['就寝', '起床', '中途覚醒', '良眠', '不眠']] },
  { name: '活動', steps: [['散歩', '作業', '余暇', '運動', '創作', '音楽', 'ドライブ'], ['落ち着いて', '楽しそう', '拒否', '途中で終了']] },
  { name: '様子', steps: [['穏やか', '上機嫌', '落ち着かない', '不安そう', '不機嫌', '興奮', '元気なし']] },
  { name: '行動', roles: ['B:行動', 'A:きっかけ', 'C:対応', 'F:機能'], steps: [
    ['自傷', '他害', '物壊し', '大声', '飛び出し', '異食', 'パニック', '常同行動'],
    ['不明', '要求', '拒否', '待たされた', '予定変更', '音・人混み', '体調', '課題', '他者との接触'],
    ['見守り', '声かけ', '場所を変える', '視覚支援', 'クールダウン', f('身体的介入あり'), f('他の職員を呼んだ')],
    ['要求（物）', '要求（活動）', '感覚', '逃避', '注目', '不明']] },
  { name: '傷', steps: [PARTS, DEGREE] },
  { name: '自傷', steps: [PARTS, DEGREE] },
  { name: '他傷', always: true, steps: [TARGET, HOW] },
  { name: '他傷企図', always: true, steps: [TARGET] },
  { name: '排便', steps: [['1', '2', '3', '4', '5', '6', '8', '9', '0']] },
  { name: '不穏時', steps: [] },
  { name: '不眠時', steps: [] },
  { name: '医療', steps: [['バイタル', '発熱', '発作', '外傷', '受診', '通院', '服薬変更']] },
  { name: '外出', steps: [['外出', '帰所', '面会', '外泊']] },
  { name: '申し送り', steps: [['引継ぎ済', f('確認が必要'), f('家族に連絡'), '職員間で共有', '会議']] },
  { name: '事故', always: true, steps: [['ヒヤリ', '転倒', '誤薬', 'けが', '無断外出']] },
  { name: '業務', whole: true, steps: [['巡視 異常なし', f('巡視 気づきあり'), '記録', '会議', '研修', '面談', '送迎', '休憩']] },
  { name: '★要追記', flagOnly: true, steps: [['あとで書く']] }
]

// ---------- ボタンの書き方（ボタン.md と同じ）：文字 ⇔ 定義 ----------
function catsToText(cats) {
  const out = ['※ 分類は「## 名前」。段は「1. 選択肢, 選択肢」（区切りは , 。、や | でも読む）。* を頭につけると ★要追記。', '※ 見出しのあとの [脈] [常に★] [全体] [印のみ] [時刻] は、そのままの意味。段の頭の [A:..][B:..][C:..][F:..] は行動分析の役割。', '']
  for (const c of cats) {
    const tags = []
    if (c.hr) tags.push('脈'); if (c.always) tags.push('常に★'); if (c.whole) tags.push('全体'); if (c.flagOnly) tags.push('印のみ'); if (c.tag === 'meal') tags.push('時刻')
    out.push('## ' + c.name + (tags.length ? ' [' + tags.join(' ') + ']' : ''))
    c.steps.forEach((st, i) => {
      const role = c.roles && c.roles[i] ? '[' + c.roles[i] + '] ' : ''
      out.push(`${i + 1}. ${role}` + (st === TARGET ? '$対象' : st.map((o) => (typeof o === 'string' ? o : '*' + o.t)).join(', ')))
    })
    out.push('')
  }
  return out.join('\n')
}
function textToCats(text) {
  const TAGS = { 脈: 'hr', '常に★': 'always', 全体: 'whole', 印のみ: 'flagOnly' }
  const cats = []
  let cur = null
  for (const ln of text.split(/\r?\n/)) {
    const t = ln.trim()
    if (!t || t[0] === '※' || t[0] === '>' || t.startsWith('//')) continue
    if (t.startsWith('##')) {
      let name = t.replace(/^#+/, '').trim()
      const tags = [...name.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1]).join(' ')
      name = name.replace(/\s*\[[^\]]*\]\s*/g, ' ').trim()
      if (!name || cats.length >= 30) { cur = null; continue }
      cur = { name: name.slice(0, 10), steps: [] }
      for (const tg of tags.split(/[\s・,、]+/)) { if (TAGS[tg]) cur[TAGS[tg]] = true; else if (tg === '時刻') cur.tag = 'meal' }
      cats.push(cur); continue
    }
    if (t.startsWith('#') || !cur || cur.steps.length >= 8) continue
    let body = t.replace(/^(?:\d+[.)．]\s*|[-*・•]\s+)/, '')
    let role = ''
    const mr = /^\[([ABCFabcf])(?:[:：]([^\]]{1,10}))?\]\s*/.exec(body)
    if (mr) { role = mr[1].toUpperCase() + (mr[2] ? ':' + mr[2].trim() : ''); body = body.slice(mr[0].length) }
    ;(cur.roles = cur.roles || [])
    if (['$対象', '＄対象', '$TARGET'].includes(body.replace(/\s/g, ''))) { cur.steps.push(TARGET); cur.roles.push(role); continue }
    const opts = []
    for (let o of body.split(/[,，、|｜]/)) {
      o = o.trim(); if (!o) continue
      const flag = '*★＊'.includes(o[0]); o = o.replace(/^[*★＊]+/, '').trim()
      if (o && opts.length < 24) opts.push(flag ? { t: o.slice(0, 12), flag: true } : o.slice(0, 12))
    }
    if (opts.length) { cur.steps.push(opts); cur.roles.push(role) }
  }
  for (const c of cats) if (!(c.roles || []).some((x) => x)) delete c.roles
  return cats.length ? cats : null
}

// ---------- 状態 ----------
const mealTag = (h) => (h < 10 ? '朝食' : h < 15 ? '昼食' : h < 21 ? '夕食' : '間食')
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.log)) return d } catch (e) { /* 初めて */ }
  return { persons: DEFAULT_PERSONS.slice(), cfgText: '', log: [], open: [], prefix: '仕事記録', vib: true, mode: 'share', remText: '', remOn: true, awake: false, fired: {} }
}
const D = load()
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)) } catch (e) { flash('保存できませんでした（端末の空きがありません）') } }
const cats = () => (D.cfgText && textToCats(D.cfgText)) || DEFAULT_CATS
const persons = () => (D.persons && D.persons.length ? D.persons : DEFAULT_PERSONS)
const S = { view: 'who', who: '', cat: null, picks: [], flash: '', undo: 0 }
const optText = (o) => (typeof o === 'string' ? o : o.t)
const optFlag = (o) => typeof o !== 'string' && !!o.flag
const hasRoles = (c) => !!(c && c.roles && c.roles.some((x) => /^[ABCF]/.test(x || '')))
const roleLabel = (r) => { const m = /^([ABCF])(?::(.+))?$/.exec(r || ''); return m ? m[2] || { A: 'きっかけ', B: '行動', C: '結果', F: '機能' }[m[1]] : '' }
const catLabel = (c) => (c.name === '行動' ? '行動分析' : c.name)
const pad = (n) => String(n).padStart(2, '0')
const ymd = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const hm = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
const today0 = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime() }
const WD = '日月火水木金土'
const buzz = (n) => { if (D.vib && navigator.vibrate) try { navigator.vibrate(n) } catch (e) { /* 無い端末 */ } }
function flash(t) { S.flash = t; const el = document.querySelector('.flash'); if (el) el.textContent = t }

// ---------- 記録 ----------
function makeRec(cat, picks, p, now) {
  const h = new Date(now).getHours()
  const flag = !!cat.always || !!cat.flagOnly || picks.some(optFlag)
  return { id: now, t: now, p: cat.whole ? '' : p === ALL ? '' : p, c: cat.tag === 'meal' ? mealTag(h) : cat.name, v: picks.map(optText), flag, r: hasRoles(cat) ? picks.map((_, i) => cat.roles[i] || '') : undefined }
}
function split(r) {
  const o = { A: [], B: [], C: [], F: [], power: '' }
  ;(r.v || []).forEach((v, i) => {
    const role = (r.r || [])[i] || ''
    if (/強さ/.test(role)) { o.power = v; return }
    if (o[role[0]]) o[role[0]].push(v)
  })
  return o
}
const isAbc = (r) => Array.isArray(r.r) && r.r.some((x) => /^[ABCF]/.test(x || ''))
function body(r) {
  if (r.c === '収束') return `収束：${(r.v || []).join('・')}（${r.dur}分）`
  if (isAbc(r)) {
    const s = split(r), out = []
    if (s.A.length) out.push('A ' + s.A.join('・'))
    if (s.B.length || s.power) out.push('B ' + s.B.join('・') + (s.power ? `（強さ ${s.power}）` : ''))
    if (s.C.length) out.push('C ' + s.C.join('・'))
    if (s.F.length) out.push('機能 ' + s.F.join('・'))
    return `${r.c}：${out.join(' → ')}`
  }
  return r.v.length ? `${r.c}：${r.v.join('・')}` : r.c
}
const line = (r) => (r.p ? `[${r.p}] ` : '') + body(r) + (r.flag ? ' ★要追記' : '')

function finish(cat, picks) {
  const rec = makeRec(cat, picks, cur(), Date.now())
  D.log.push(rec)
  if (hasRoles(cat) && (rec.r || []).some((x) => /^B/.test(x))) {
    const b = picks.filter((_, i) => /^B/.test(cat.roles[i] || '') && !/強さ/.test(cat.roles[i])).map(optText).join('・') || cat.name
    D.open = (D.open || []).concat([{ id: rec.id, t: rec.t, p: rec.p, b }]).slice(-3)
  }
  save(); buzz(40)
  S.cat = null; S.picks = []; S.who = ''; S.view = 'who'; S.flash = `記録しました：${line(rec)}`; render()
}
function settle(o) {
  const now = Date.now(), min = Math.max(1, Math.round((now - o.t) / 60000))
  D.log.push({ id: now, t: now, p: o.p, c: '収束', v: [o.b], ref: o.id, dur: min, flag: false })
  D.open = (D.open || []).filter((x) => x.id !== o.id)
  save(); buzz(40); S.who = ''; S.view = 'who'; S.flash = `収まった：${o.p ? o.p + ' ' : ''}${o.b}（${min}分）`; render()
}
const cur = () => S.who || ALL
function undoLast() {
  const live = D.log.filter((r) => !r.del)
  const r = live[live.length - 1]
  if (!r) return
  if (S.undo < 2) { S.undo = 2; render(); return }
  D.log = D.log.filter((x) => x !== r)
  D.open = (D.open || []).filter((x) => x.id !== r.id)
  save(); S.undo = 0; flash('直前の記録を取り消しました'); render()
}

// ---------- Excel ----------
function rowsFor(recs) {
  const head = ['日付', '時刻', '利用者', '分類', '内容', 'きっかけ(A)', '行動(B)', '強さ', '対応(C)', '機能', '★要追記', '収まるまで(分)']
  const rows = [head]
  for (const r of recs.slice().sort((a, b) => a.t - b.t)) {
    const s = isAbc(r) ? split(r) : null
    rows.push([ymd(r.t), hm(r.t), r.p || '', r.c, r.c === '収束' ? `${(r.v || []).join('・')} が収まった` : (r.v || []).join('・'),
      s ? s.A.join('・') : '', s ? s.B.join('・') : '', s ? s.power : '', s ? s.C.join('・') : '', s ? s.F.join('・') : '', r.flag ? '★' : '', r.c === '収束' ? r.dur : ''])
  }
  return rows
}
function analysisRows(recs) {
  const beh = recs.filter((r) => isAbc(r))
  const out = [['行動分析（件数）', '', '', ''], ['利用者', '行動', '件数', '収まるまで平均(分)']]
  const key = {}
  for (const r of beh) { const s = split(r); const b = s.B.join('・') || r.c; const k = (r.p || '全体') + '\u0001' + b; (key[k] = key[k] || { n: 0, d: [] }).n++ }
  const dur = {}
  for (const r of recs.filter((x) => x.c === '収束')) { const o = beh.find((b) => b.id === r.ref); if (o) { const k = (o.p || '全体') + '\u0001' + (split(o).B.join('・') || o.c); (dur[k] = dur[k] || []).push(r.dur) } }
  Object.keys(key).sort().forEach((k) => { const [p, b] = k.split('\u0001'); const d = dur[k]; out.push([p, b, key[k].n, d ? Math.round(d.reduce((a, c) => a + c, 0) / d.length) : '']) })
  out.push([''], ['きっかけ × 行動（件数）'], ['きっかけ', '行動', '件数'])
  const ab = {}
  for (const r of beh) { const s = split(r); const k = (s.A.join('・') || '（なし）') + '\u0001' + (s.B.join('・') || r.c); ab[k] = (ab[k] || 0) + 1 }
  Object.keys(ab).sort().forEach((k) => { const [a, b] = k.split('\u0001'); out.push([a, b, ab[k]]) })
  out.push([''], ['機能の見立て（件数）'], ['利用者', '機能', '件数'])
  const fn = {}
  for (const r of beh) { const s = split(r); for (const x of s.F) { const k = (r.p || '全体') + '\u0001' + x; fn[k] = (fn[k] || 0) + 1 } }
  Object.keys(fn).sort().forEach((k) => { const [p, x] = k.split('\u0001'); out.push([p, x, fn[k]]) })
  return out
}
function pick(range) {
  const live = D.log.filter((r) => !r.del)
  if (range === 'today') return live.filter((r) => r.t >= today0(Date.now()))
  if (range === 'all') return live
  return live.filter((r) => !r.s)
}
async function exportXlsx(range) {
  const recs = pick(range)
  if (!recs.length) { flash('送る記録がありません'); return }
  const bytes = window.makeXlsx([
    { name: '記録', freeze: true, widths: [12, 7, 8, 10, 34, 18, 14, 8, 20, 12, 9, 12], rows: rowsFor(recs) },
    { name: '行動分析', widths: [14, 18, 12, 18], rows: analysisRows(recs) }
  ])
  const stamp = new Date(); const name = `${D.prefix || '仕事記録'}_${ymd(stamp.getTime()).replace(/-/g, '')}_${pad(stamp.getHours())}${pad(stamp.getMinutes())}.xlsx`
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  const file = new File([bytes], name, { type })
  let done = false
  if (D.mode === 'share' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); done = true } catch (e) { if (e && e.name === 'AbortError') { flash('共有をやめました（記録は送っていません）'); render(); return } }
  }
  if (!done) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click()
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 4000)
  }
  recs.forEach((r) => { r.s = 1 }); save()
  flash(done ? `共有しました：${name}（${recs.length} 件）` : `ダウンロードに保存しました：${name}（${recs.length} 件）`); render()
}


// ---------- リマインド（shigoto-watch/shared/reminder.js と同じ書き方） ----------
// 1 行に 1 件：「7:30 申し送り」（毎日）・「平日 10:00 服薬確認」・「月水金 19:00 入浴」・「12/3 14:00 面会」（その日だけ）
const WDN = '日月火水木金土'
const zen = (x) => String(x || '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/：/g, ':').replace(/／/g, '/').replace(/　/g, ' ')
const REM_LINE = /^(?:(\d{1,2})(?:\/|月)(\d{1,2})日?\s*)?(?:(毎日|平日|土日|週末|[日月火水木金土]{1,7})\s*)?(\d{1,2})(?::(\d{2})|時(?:(\d{1,2})分?)?)\s*(.*)$/
function daysOf(spec) {
  if (!spec || spec === '毎日') return null
  if (spec === '平日') return [1, 2, 3, 4, 5]
  if (spec === '土日' || spec === '週末') return [0, 6]
  return [...new Set([...spec].map((c) => WDN.indexOf(c)).filter((d) => d >= 0))]
}
function parseReminders(text) {
  const out = []
  for (const raw of String(text || '').split(/\r?\n/).slice(0, 100)) {
    const t0 = zen(raw).trim().replace(/^(?:[-*・•]\s+|\d+[.)．]\s+)/, '')
    if (!t0 || /^[#＃※>]/.test(t0) || t0.startsWith('//')) continue
    const m = REM_LINE.exec(t0); if (!m) continue
    const h = +m[4], mi = +(m[5] != null ? m[5] : m[6] != null ? m[6] : 0)
    if (h > 23 || mi > 59) continue
    let date = null
    if (m[1]) { const mo = +m[1], d = +m[2]; if (mo < 1 || mo > 12 || d < 1 || d > 31) continue; date = { mo, d } }
    const what = (m[7] || '').trim().slice(0, 24) || '予定'
    const days = daysOf(m[3])
    out.push({ key: `${date ? date.mo + '/' + date.d : ''}|${days ? days.join('') : '*'}|${h}:${mi}|${what}`, h, m: mi, what, days, date })
  }
  return out
}
const occursOn = (e, d) => (e.date ? d.getMonth() + 1 === e.date.mo && d.getDate() === e.date.d : !e.days || e.days.includes(d.getDay()))
function dueNow(entries, now, fired) {
  const out = []
  for (const e of entries) {
    if (!occursOn(e, now)) continue
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate(), e.h, e.m, 0)
    const diff = now - t, k = e.key + '@' + ymd(now.getTime())
    if (diff >= -60000 && diff <= 10 * 60000 && !fired[k]) out.push(Object.assign({ firedKey: k }, e))
  }
  return out
}
function nextRem(entries, now) {
  let best = null
  for (const e of entries) for (let k = 0; k <= 8; k++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, e.h, e.m, 0)
    if (!occursOn(e, d) || d <= now) continue
    if (!best || d < best.d) best = { e, d }
    break
  }
  return best
}
const remLabel = (e) => `${e.h}:${pad(e.m)} ${e.what}`
function remAlert(e) {
  buzzPattern([300, 150, 300, 150, 300])
  showBanner(`${e.h}時${pad(e.m)}分　「${e.what}」の時間です`)
  try {
    if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) {
      navigator.serviceWorker.ready.then((reg) => reg.showNotification('仕事記録', { body: `${e.h}:${pad(e.m)}　${e.what}`, tag: e.firedKey, vibrate: [300, 150, 300], requireInteraction: true })).catch(() => {})
    }
  } catch (err) { /* 通知が使えない端末 */ }
}
function buzzPattern(p) { if (D.vib && navigator.vibrate) try { navigator.vibrate(p) } catch (e) { /* 無い端末 */ } }
function showBanner(text) {
  let b = document.getElementById('alert')
  if (!b) { b = document.createElement('div'); b.id = 'alert'; document.body.append(b) }
  const line = document.createElement('div'); line.className = 'item'
  line.append(document.createTextNode(text))
  const ok = document.createElement('button'); ok.textContent = '確認'; ok.className = 'sm'; ok.addEventListener('click', () => { line.remove(); if (!b.children.length) b.remove() })
  line.append(ok); b.append(line)
}
function remCheck() {
  if (!D.remOn) return
  const now = new Date(), due = dueNow(parseReminders(D.remText), now, D.fired || {})
  if (!due.length) return
  D.fired = D.fired || {}
  const today = ymd(now.getTime())
  for (const k of Object.keys(D.fired)) if (!k.endsWith('@' + today)) delete D.fired[k]
  for (const e of due) { D.fired[e.firedKey] = 1; remAlert(e) }
  save()
}
// 画面を点けたままにする（リマインドは、アプリが開いているあいだだけ鳴るため）
let wake = null
async function keepAwake() {
  try {
    if (D.awake && 'wakeLock' in navigator && document.visibilityState === 'visible' && !wake) {
      wake = await navigator.wakeLock.request('screen')
      wake.addEventListener('release', () => { wake = null })
    } else if (!D.awake && wake) { await wake.release(); wake = null }
  } catch (e) { wake = null }
}
document.addEventListener('visibilitychange', () => { keepAwake(); remCheck() })

// カレンダー（.ics）：カレンダーアプリに入れると、アプリを開いていなくても通知が鳴る
function makeIcs(entries) {
  const esc = (x) => String(x).replace(/[\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n')
  const now = new Date(), stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`
  const BY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//shigoto-pwa//JA', 'CALSCALE:GREGORIAN']
  entries.forEach((e, i) => {
    let start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), e.h, e.m, 0), rule = ''
    if (e.date) {
      start = new Date(now.getFullYear(), e.date.mo - 1, e.date.d, e.h, e.m, 0)
      if (start < now) start = new Date(now.getFullYear() + 1, e.date.mo - 1, e.date.d, e.h, e.m, 0)
    } else {
      for (let k = 0; k < 8; k++) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, e.h, e.m, 0); if (occursOn(e, d)) { start = d; break } }
      rule = e.days ? `RRULE:FREQ=WEEKLY;BYDAY=${e.days.map((d) => BY[d]).join(',')}` : 'RRULE:FREQ=DAILY'
    }
    const f = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
    const end = new Date(start.getTime() + 10 * 60000)
    L.push('BEGIN:VEVENT', `UID:shigoto-${i}-${f(start)}@shigoto-pwa`, `DTSTAMP:${stamp}`, `DTSTART:${f(start)}`, `DTEND:${f(end)}`, `SUMMARY:${esc(e.what)}`)
    if (rule) L.push(rule)
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.what)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT')
  })
  L.push('END:VCALENDAR')
  return L.join('\r\n') + '\r\n'
}

// ---------- 設定ファイル（ボタン・記号・リマインドをまとめて 1 つに。複数のスマホで同じ設定にする） ----------
function settingsObj() {
  return { app: 'shigoto-pwa', format: 1, saved: new Date().toISOString(), persons: persons(), buttons: D.cfgText || catsToText(DEFAULT_CATS), reminders: D.remText || '', remOn: !!D.remOn, prefix: D.prefix || '仕事記録', vib: !!D.vib, mode: D.mode, awake: !!D.awake }
}
function applySettings(o) {
  if (!o || o.app !== 'shigoto-pwa' || typeof o.format !== 'number') throw new Error('仕事記録の設定ファイルではありません')
  const msgs = []
  if (Array.isArray(o.persons) && o.persons.length) { D.persons = [...new Set(o.persons.map((x) => String(x).slice(0, 8)).filter(Boolean))].slice(0, 16); msgs.push(`記号 ${D.persons.length}`) }
  if (typeof o.buttons === 'string') {
    const c = textToCats(o.buttons)
    if (c) { D.cfgText = o.buttons === catsToText(DEFAULT_CATS) ? '' : o.buttons; msgs.push(`ボタン ${c.length} 分類`) }
  }
  if (typeof o.reminders === 'string') { D.remText = o.reminders; msgs.push(`リマインド ${parseReminders(o.reminders).length} 件`) }
  if (typeof o.remOn === 'boolean') D.remOn = o.remOn
  if (typeof o.prefix === 'string' && o.prefix.trim()) D.prefix = o.prefix.trim().slice(0, 30)
  if (typeof o.vib === 'boolean') D.vib = o.vib
  if (o.mode === 'share' || o.mode === 'download') D.mode = o.mode
  if (typeof o.awake === 'boolean') D.awake = o.awake
  save(); keepAwake()
  return msgs.join('・')
}
async function giveFile(file, okText) {
  if (D.mode === 'share' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: file.name }); flash(`${okText}（共有）：${file.name}`); return true } catch (e) { if (e && e.name === 'AbortError') { flash('共有をやめました'); return false } }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click()
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 4000)
  flash(`${okText}（ダウンロードに保存）：${file.name}`); return true
}
async function exportSettings() {
  const st = new Date(), name = `${D.prefix || '仕事記録'}設定_${ymd(st.getTime()).replace(/-/g, '')}.json`
  await giveFile(new File([JSON.stringify(settingsObj(), null, 2)], name, { type: 'application/json' }), '設定ファイルを書き出しました')
}
function importSettings() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json,text/plain,*/*'
  inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0]; if (!f) return
    try {
      const o = JSON.parse(await f.text())
      if (!confirm('この端末のボタン・記号・リマインドを、ファイルの内容に置きかえます。記録は消えません。よろしいですか？')) return
      flash(`読み込みました：${applySettings(o)}`); render()
    } catch (e) { flash('読み込めませんでした：' + (e && e.message ? e.message : '形式が違います')) }
  })
  inp.click()
}
async function exportIcs() {
  const es = parseReminders(D.remText)
  if (!es.length) { flash('リマインドが書かれていません'); return }
  await giveFile(new File([makeIcs(es)], `${D.prefix || '仕事記録'}リマインド.ics`, { type: 'text/calendar' }), `カレンダー用に書き出しました（${es.length} 件）`)
}

// ---------- 画面 ----------
const $app = document.getElementById('app')
function el(tag, attrs, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs || {})) { if (k === 'class') e.className = v; else if (k === 'on') e.addEventListener('click', v); else if (k === 'text') e.textContent = v; else e.setAttribute(k, v) }
  for (const c of kids.flat()) if (c) e.append(c)
  return e
}
const btn = (text, on, cls) => el('button', { class: cls || '', on, text })
const flashEl = () => el('div', { class: 'flash', text: S.flash || '' })

function render() {
  $app.replaceChildren()
  const v = S.view
  document.getElementById('head').textContent = v === 'who' ? '' : `${cur() === ALL ? '全体' : cur()}　未送信 ${D.log.filter((r) => !r.del && !r.s).length} 件`
  ;({ who: vWho, home: vHome, step: vStep, log: vLog, set: vSet }[v] || vWho)()
}
function vWho() {
  $app.append(el('h2', { text: 'だれの記録ですか' }), flashEl())
  { const n = D.remOn ? nextRem(parseReminders(D.remText), new Date()) : null; if (n) $app.append(el('div', { class: 'note', style: 'text-align:center', text: `次のリマインド：${pad(n.e.h)}:${pad(n.e.m)} ${n.e.what}` })) }
  for (const o of D.open || []) {
    const min = Math.max(1, Math.round((Date.now() - o.t) / 60000))
    $app.append(btn(`収まった：${o.p ? o.p + ' ' : ''}${o.b}（${min}分）`, () => settle(o), 'flag'))
  }
  const g = el('div', { class: 'grid' })
  g.append(btn('全体', () => { S.who = ALL; S.view = 'home'; render() }, 'wide big'))
  for (const p of persons()) g.append(btn(p, () => { S.who = p; S.view = 'home'; S.flash = ''; render() }, 'big'))
  $app.append(g, el('div', { class: 'grid one', style: 'margin-top:14px' }, btn(`きょうの記録　${pick('today').length} 件`, () => { S.view = 'log'; S.undo = 0; render() }, 'sm'), btn('設定・Excel・リマインド', () => { S.view = 'set'; render() }, 'sm')))
}
function vHome() {
  const g = el('div', { class: 'grid' })
  $app.append(btn(`◀ ${cur() === ALL ? '全体' : cur()}　（変える）`, () => { S.view = 'who'; S.flash = ''; render() }, 'big'), flashEl())
  // 収まった
  for (const o of D.open || []) {
    const min = Math.max(1, Math.round((Date.now() - o.t) / 60000))
    $app.append(btn(`収まった：${o.p ? o.p + ' ' : ''}${o.b}（${min}分）`, () => settle(o), 'flag'))
  }
  const all = cats(), ai = all.findIndex((c) => c.name === '行動')
  const open = (c) => { S.cat = c; S.picks = []; S.flash = ''; if (!c.steps.length) { finish(c, []); return } S.view = 'step'; render() }
  if (ai >= 0) g.append(btn(catLabel(all[ai]), () => open(all[ai]), 'red'))
  all.forEach((c, i) => { if (i !== ai) g.append(btn(c.name, () => open(c), c.flagOnly || c.always ? 'flag' : '')) })
  $app.append(g, el('div', { class: 'grid one', style: 'margin-top:14px' }, btn(`きょうの記録　${pick('today').length} 件`, () => { S.view = 'log'; S.undo = 0; render() }, 'sm'), btn('設定・Excel・リマインド', () => { S.view = 'set'; render() }, 'sm')))
}
function vStep() {
  const c = S.cat, k = S.picks.length
  const rl = hasRoles(c) ? roleLabel((c.roles || [])[k]) : ''
  $app.append(el('h2', { text: `${catLabel(c)}${c.steps.length > 1 ? `　${k + 1}/${c.steps.length}` : ''}${c.whole ? '' : '　' + cur()}${rl ? '　' + rl : ''}` }), flashEl())
  let opts = c.steps[k]
  if (opts === TARGET) opts = persons().filter((x) => x !== cur()).concat(['職員'])
  const g = el('div', { class: 'grid' })
  for (const o of opts) g.append(btn(optText(o), () => { S.picks.push(o); if (S.picks.length >= c.steps.length) finish(c, S.picks); else { buzz(15); render() } }, optFlag(o) ? 'flag' : ''))
  $app.append(g, el('div', { class: 'grid one', style: 'margin-top:14px' }, btn(k > 0 ? '◀ ひとつ前' : '◀ もどる', () => { if (k > 0) S.picks.pop(); else { S.view = 'home'; S.cat = null } render() }, 'sm')))
}
function vLog() {
  $app.append(el('h2', { text: 'きょうの記録' }), flashEl())
  const rows = pick('today').slice().reverse()
  if (!rows.length) $app.append(el('div', { class: 'note', text: 'きょうの記録は、まだありません' }))
  for (const r of rows) $app.append(el('div', { class: 'row' + (r.flag ? ' flag' : '') + (r.s ? ' sent' : '') }, el('small', { text: hm(r.t) + ' ' }), (r.s ? '' : '・') + line(r)))
  $app.append(el('div', { class: 'note', text: '・は、まだ Excel に出していないもの' }),
    el('div', { class: 'grid one' }, btn(S.undo ? 'もう一度押すと、直前の記録を取り消します' : '直前を取り消す', undoLast, 'sm'), btn('◀ もどる', () => { S.view = S.who ? 'home' : 'who'; render() }, 'sm')))
}
function sel(opts, val, on) {
  const x = el('select', {}, ...opts.map(([v, t]) => { const o = el('option', { value: String(v), text: t }); if (String(val) === String(v)) o.selected = true; return o }))
  x.addEventListener('change', () => on(x.value)); return x
}
function vSet() {
  $app.append(el('h2', { text: '設定' }), flashEl())
  const grid = (...k) => el('div', { class: 'grid one stack' }, ...k)
  // 1 Excel
  $app.append(el('h2', { text: 'Excel にして送る' }), grid(
    btn(`まだ送っていない記録（${pick('unsent').length} 件）`, () => exportXlsx('unsent'), 'big'),
    btn(`きょうの記録（${pick('today').length} 件）`, () => exportXlsx('today'), 'sm'),
    btn(`すべて（${pick('all').length} 件）`, () => exportXlsx('all'), 'sm')),
    el('label', { text: '送り方（Excel・設定ファイル・カレンダー共通）' }),
    sel([['share', '共有（Teams などを選ぶ）'], ['download', 'ダウンロードに保存']], D.mode, (v) => { D.mode = v; save() }),
    el('div', { class: 'note', text: 'Android の Chrome は、アプリが保存先のフォルダを直接指定することはできません。「共有」なら、Teams・OneDrive・メールなど、そのとき送り先を選べます。「ダウンロード」は端末の「ダウンロード」に入ります（Chrome の設定の「ダウンロード前に保存場所を確認する」を入れると、そのつど場所を選べます）。' }))
  // 2 設定ファイル
  $app.append(el('h2', { text: '設定ファイル（複数のスマホで同じ設定に）' }), grid(
    btn('設定を書き出す（ボタン・記号・リマインド）', exportSettings, 'big'),
    btn('設定ファイルを読み込む', importSettings, 'sm')),
    el('div', { class: 'note', text: '1 台で設定して「書き出す」→ Teams などで他のスマホに送り、そのスマホで「読み込む」。置きかえるのは設定だけで、記録は変わりません。ファイル名の頭・バイブ・送り方・画面を点けたままも、いっしょに入ります。' }))
  // 3 リマインド
  const next = nextRem(parseReminders(D.remText), new Date())
  const rta = el('textarea', { spellcheck: 'false', style: 'min-height:130px', placeholder: '7:30 申し送り\n平日 10:00 服薬確認\n月水金 19:00 入浴\n12/3 14:00 面会' }); rta.value = D.remText || ''
  $app.append(el('h2', { text: 'リマインド' }),
    el('label', { text: '1 行に 1 件（毎日：7:30 …／平日・土日・月水金：平日 8:00 …／その日だけ：12/3 14:00 …）' }), rta,
    grid(btn('リマインドを保存', () => { D.remText = rta.value; save(); flash(`リマインドを保存しました（${parseReminders(rta.value).length} 件）`); render() }, 'sm')),
    el('div', { class: 'note', text: next ? `次：${next.d.getMonth() + 1}/${next.d.getDate()} ${remLabel(next.e)}` : '予定はまだありません' }),
    el('label', { text: 'リマインド' }), sel([[1, '入（アプリを開いているあいだ鳴る）'], [0, '切']], D.remOn ? 1 : 0, (v) => { D.remOn = v === '1'; save() }),
    el('label', { text: '画面を点けたままにする（開いているあいだ、リマインドを逃さないため。電池は減る）' }), sel([[0, '消えてよい'], [1, '点けたまま']], D.awake ? 1 : 0, (v) => { D.awake = v === '1'; save(); keepAwake() }),
    grid(btn('通知を許可する', async () => { try { const r = await Notification.requestPermission(); flash(r === 'granted' ? '通知を許可しました' : '通知は許可されませんでした') } catch (e) { flash('この端末では通知が使えません') } }, 'sm'),
      btn('カレンダーに入れる（.ics を書き出す）', exportIcs, 'sm')),
    el('div', { class: 'note', text: 'このアプリは、閉じているあいだは鳴らせません（Chrome の決まり）。閉じていても確実に鳴らしたい予定は、「カレンダーに入れる」で書き出した .ics を開いて、Google カレンダーなどに取り込んでください（毎日・曜日の繰り返しも入ります）。' }))
  // 4 その他
  const prefix = el('input', { value: D.prefix || '', maxlength: '30' })
  prefix.addEventListener('change', () => { D.prefix = prefix.value.trim() || '仕事記録'; save() })
  const per = el('input', { value: persons().join(' '), maxlength: '200' })
  per.addEventListener('change', () => { const a = per.value.split(/[\s,、|｜]+/).filter(Boolean).map((x) => x.slice(0, 8)); D.persons = [...new Set(a)].slice(0, 16); save(); flash('利用者の記号を変えました') })
  const ta = el('textarea', { spellcheck: 'false' }); ta.value = D.cfgText || catsToText(DEFAULT_CATS)
  $app.append(el('h2', { text: 'ボタン・記号・そのほか' }),
    el('label', { text: 'ファイル名の頭（例：仕事記録_20261128_1530.xlsx）' }), prefix,
    el('label', { text: 'バイブ' }), sel([[1, '押したとき震える'], [0, '震えない']], D.vib ? 1 : 0, (v) => { D.vib = v === '1'; save() }),
    el('label', { text: '利用者の記号（空白で区切る。イニシャル＋番号だけにして、名前は入れない）' }), per,
    el('label', { text: 'ボタン（分類・段・選択肢。書き方は上の ※ のとおり）' }), ta,
    el('div', { class: 'grid' }, btn('ボタンを保存', () => { const c = textToCats(ta.value); if (!c) { flash('分類が読み取れませんでした（## 名前 の行が要ります）'); return } D.cfgText = ta.value; save(); flash(`ボタンを保存しました（${c.length} 分類）`); render() }, 'sm'), btn('初期のボタンに戻す', () => { D.cfgText = ''; save(); flash('初期のボタンに戻しました'); render() }, 'sm')),
    el('div', { class: 'note', text: '記録は、この端末の中にだけ残ります（サーバーには送りません）。ブラウザのデータを消すと、Excel にしていない記録も消えます。' }),
    el('div', { class: 'grid one', style: 'margin-top:14px' }, btn('◀ もどる', () => { S.view = S.who ? 'home' : 'who'; render() }, 'sm')),
    el('div', { class: 'note', style: 'text-align:center', text: '仕事記録 ' + VERSION }))
}

// ---------- 時計 ----------
function tick() {
  const n = new Date()
  document.getElementById('date').textContent = `${n.getMonth() + 1}月${n.getDate()}日（${WD[n.getDay()]}）`
  document.getElementById('time').textContent = `${pad(n.getHours())}:${pad(n.getMinutes())}`
}
tick(); setInterval(() => { tick(); remCheck() }, 5000)
keepAwake(); remCheck()
render()
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
