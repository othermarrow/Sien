// 仕事記録（スマホ版 PWA）。時計版（shigoto-watch）のボタンをそのまま画面にしたもの。
// 記録は端末の中（localStorage）だけに置き、「Excel にして送る」で .xlsx を作って、共有（Teams など）かダウンロードに出す。
'use strict'
const VERSION = '1.6.0'
const KEY = 'shigoto-pwa.v1'
const ALL = '（全体）'
const TARGET = '$TARGET'

// ---------- 組み込みのボタン（shigoto-watch/shared/items.js と同じ） ----------
const f = (t) => ({ t, flag: true })
const PARTS = ['頭', '顔', '目', '口', '首', '肩', '腕', '手', '指', '胸', '腹', '背中', '腰', '脚', '足']
const DEGREE = ['発赤', '擦過傷', '切り傷', '打撲', '腫れ', '出血', '内出血', '水疱', f('要受診')]
const HOW = ['叩く', '蹴る', '噛む', '抓る', '引っ掻く', '髪を引く', '押す', '頭突き', '物を投げる', 'その他']
// 公開するので、初期値は仮の記号。本物の記号は、設定の「利用者の記号」で入れる（端末の中だけに残る）
const DEFAULT_PERSONS = []   // 空欄：記号は、設定で入れる（公開のアプリには、利用者さんの記号を入れない）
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
  return { persons: DEFAULT_PERSONS.slice(), cfgText: '', log: [], open: [], prefix: '仕事記録', vib: true, mode: 'share', remText: '', remDone: {}, remNotify: false }
}
const D = load()
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)) } catch (e) { flash('保存できませんでした（端末の空きがありません）') } }
const cats = () => (D.cfgText && textToCats(D.cfgText)) || DEFAULT_CATS
const persons = () => (D.persons && D.persons.length ? D.persons : DEFAULT_PERSONS)
const S = { view: 'who', who: '', cat: null, picks: [], flash: '', undo: 0, when: null, back: 'home', free: null, editId: 0 }
const optText = (o) => (typeof o === 'string' ? o : o.t)
const optFlag = (o) => typeof o !== 'string' && !!o.flag
const hasRoles = (c) => !!(c && c.roles && c.roles.some((x) => /^[ABCF]/.test(x || '')))
const roleLabel = (r) => { const m = /^([ABCF])(?::(.+))?$/.exec(r || ''); return m ? m[2] || { A: 'きっかけ', B: '行動', C: '結果', F: '機能' }[m[1]] : '' }
const isBeh = (c) => c.name === '行動' || c.name === '行動分析'
const catLabel = (c) => (c.name === '行動' ? '行動分析' : c.name)
const pad = (n) => String(n).padStart(2, '0')
const ymd = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const hm = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
const today0 = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime() }
const WD = '日月火水木金土'
const buzz = (n) => { if (D.vib && navigator.vibrate) try { navigator.vibrate(n) } catch (e) { /* 無い端末 */ } }
function flash(t) { S.flash = t; const el = document.querySelector('.flash'); if (el) el.textContent = t }

// ---------- 記録 ----------
function makeRec(cat, picks, p, now, id) {
  const h = new Date(now).getHours()
  const flag = !!cat.always || !!cat.flagOnly || picks.some(optFlag)
  return { id: id || now, t: now, p: cat.whole ? '' : p === ALL ? '' : p, c: cat.tag === 'meal' ? mealTag(h) : cat.name, v: picks.map(optText), flag, r: hasRoles(cat) ? picks.map((_, i) => cat.roles[i] || '') : undefined }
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

// 記録のあとの id は、記録した瞬間（重ならないように）。t は、あったこと の時刻（「記録の時刻」で直せる）
function newId() { let i = Date.now(); while (D.log.some((r) => r.id === i)) i++; return i }
const eventTime = () => S.when || Date.now()
function finish(cat, picks) {
  const rec = makeRec(cat, picks, cur(), eventTime(), newId())
  S.when = null
  D.log.push(rec)
  if (hasRoles(cat) && (rec.r || []).some((x) => /^B/.test(x))) {
    const b = picks.filter((_, i) => /^B/.test(cat.roles[i] || '') && !/強さ/.test(cat.roles[i])).map(optText).join('・') || cat.name
    D.open = (D.open || []).concat([{ id: rec.id, t: rec.t, p: rec.p, b }]).slice(-3)
  }
  save(); buzz(40)
  S.cat = null; S.picks = []; S.who = ''; S.view = 'who'; S.flash = `記録しました：${line(rec)}`; render()
}
function settle(o) {
  const t = eventTime(), min = Math.max(1, Math.round((t - o.t) / 60000))
  S.when = null
  D.log.push({ id: newId(), t, p: o.p, c: '収束', v: [o.b], ref: o.id, dur: min, flag: false })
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
  const head = ['利用者', '日付', '時刻', '分類', '内容', 'きっかけ(A)', '行動(B)', '強さ', '対応(C)', '機能', '★要追記', '収まるまで(分)']
  const rows = [head]
  for (const r of recs.slice().sort((a, b) => a.t - b.t)) {
    const s = isAbc(r) ? split(r) : null
    rows.push([r.p || '', ymd(r.t), hm(r.t), r.c, r.c === '収束' ? `${(r.v || []).join('・')} が収まった` : (r.v || []).join('・'),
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
    { name: '記録', freeze: true, widths: [8, 12, 7, 10, 34, 18, 14, 8, 20, 12, 9, 12], rows: rowsFor(recs) },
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


// ---------- 設定ファイル（ボタン・記号をまとめて 1 つに。複数のスマホで同じ設定にする） ----------
function settingsObj() {
  return { app: 'shigoto-pwa', format: 1, saved: new Date().toISOString(), persons: persons(), buttons: D.cfgText || catsToText(DEFAULT_CATS), prefix: D.prefix || '仕事記録', vib: !!D.vib, mode: D.mode, reminders: D.remText || '' }
}
function applySettings(o) {
  if (!o || o.app !== 'shigoto-pwa' || typeof o.format !== 'number') throw new Error('仕事記録の設定ファイルではありません')
  const msgs = []
  if (Array.isArray(o.persons) && o.persons.length) { D.persons = [...new Set(o.persons.map((x) => String(x).slice(0, 8)).filter(Boolean))].slice(0, 16); msgs.push(`記号 ${D.persons.length}`) }
  if (typeof o.buttons === 'string') {
    const c = textToCats(o.buttons)
    if (c) { D.cfgText = o.buttons === catsToText(DEFAULT_CATS) ? '' : o.buttons; msgs.push(`ボタン ${c.length} 分類`) }
  }
  if (typeof o.prefix === 'string' && o.prefix.trim()) D.prefix = o.prefix.trim().slice(0, 30)
  if (typeof o.vib === 'boolean') D.vib = o.vib
  if (o.mode === 'share' || o.mode === 'download') D.mode = o.mode
  if (typeof o.reminders === 'string') { D.remText = o.reminders.slice(0, 4000); msgs.push(`リマインド ${parseRem(D.remText).length}`) }
  save()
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
      if (!confirm('この端末のボタン・記号を、ファイルの内容に置きかえます。記録は消えません。よろしいですか？')) return
      flash(`読み込みました：${applySettings(o)}`); render()
    } catch (e) { flash('読み込めませんでした：' + (e && e.message ? e.message : '形式が違います')) }
  })
  inp.click()
}

// ---------- リマインド（1.5.0）：開いているあいだ、画面に出し、時刻に振動・通知する ----------
// 閉じているあいだは鳴らせない（PWA の決まり）。閉じているときの予定は、カレンダーや時計のアラームに任せる。
// 書き方：1 行 1 件。「7:30 薬を飲む」「平日 8:00 申し送り」「土日 9:00 ○○」「月水金 14:30 ○○」「毎日」も可。
const REM_DAYS = { 毎日: [0, 1, 2, 3, 4, 5, 6], 平日: [1, 2, 3, 4, 5], 土日: [0, 6], 週末: [0, 6], 休日: [0, 6] }
function parseRem(text) {
  const out = []
  for (const ln of String(text || '').split(/\r?\n/)) {
    const t = ln.trim().replace(/[：]/g, ':').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248))
    if (!t || t[0] === '※' || t[0] === '#' || t.startsWith('//')) continue
    const m = /^(?:(毎日|平日|土日|週末|休日|[日月火水木金土・、,]+)\s*)?(\d{1,2}):(\d{2})\s*(.*)$/.exec(t)
    if (!m) continue
    const h = +m[2], mi = +m[3]; if (h > 23 || mi > 59) continue
    let days = REM_DAYS['毎日']
    if (m[1]) days = REM_DAYS[m[1]] || [...new Set([...m[1]].map((c) => WD.indexOf(c)).filter((x) => x >= 0))]
    if (!days.length) continue
    out.push({ key: `${pad(h)}:${pad(mi)} ${m[4] || ''}`, h, mi, days, text: (m[4] || '').trim().slice(0, 60) || 'リマインド' })
    if (out.length >= 30) break
  }
  return out
}
const remToday = (now) => parseRem(D.remText).filter((r) => r.days.includes(new Date(now).getDay())).sort((a, b) => a.h * 60 + a.mi - (b.h * 60 + b.mi))
function remDoneSet() {
  const d = ymd(Date.now())
  if (!D.remDone || D.remDone.d !== d) D.remDone = { d, k: [] }
  return D.remDone
}
const remMin = (r) => r.h * 60 + r.mi
let remFired = {}                               // きょう、もう鳴らしたもの（再読み込みしても二重に鳴らないよう、Done と別に持つ）
function remRender() {
  const box = document.getElementById('rem'); if (!box) return
  box.replaceChildren()
  const now = new Date(), nm = now.getHours() * 60 + now.getMinutes()
  const done = remDoneSet().k
  const list = remToday(now.getTime())
  const due = list.filter((r) => remMin(r) <= nm && !done.includes(r.key))
  const next = list.find((r) => remMin(r) > nm)
  for (const r of due.slice(-4)) {
    const late = nm - remMin(r)
    box.append(el('div', { class: 'remrow due' }, el('span', { text: `🔔 ${pad(r.h)}:${pad(r.mi)}　${r.text}${late >= 1 ? `（${late >= 60 ? Math.floor(late / 60) + '時間' + (late % 60 ? late % 60 + '分' : '') : late + '分'}前）` : ''}` }),
      el('button', { class: 'remok', text: '済', on: () => { remDoneSet().k.push(r.key); save(); remRender() } })))
  }
  if (due.length > 4) box.append(el('div', { class: 'remrow dim', text: `ほか ${due.length - 4} 件（設定の一覧で見られます）` }))
  if (next) {
    const left = remMin(next) - nm
    const soon = left <= 10
    box.append(el('div', { class: 'remrow next' + (soon ? ' soon' : '') },
      el('span', { class: 'rl', text: '次のリマインド' }),
      el('span', { class: 'rt', text: `${pad(next.h)}:${pad(next.mi)}　${next.text}` }),
      el('span', { class: 'rm', text: left >= 60 ? `あと ${Math.floor(left / 60)} 時間${left % 60 ? left % 60 + ' 分' : ''}` : `あと ${left} 分` })))
  } else if (list.length) box.append(el('div', { class: 'remrow dim', text: 'きょうのリマインドは、もうありません' }))
}
function remCheck() {
  if (!D.remText) return
  const now = new Date(), nm = now.getHours() * 60 + now.getMinutes(), d = ymd(now.getTime())
  if (remFired.d !== d) remFired = { d, k: {} }
  for (const r of remToday(now.getTime())) {
    if (remMin(r) !== nm || remFired.k[r.key] || remDoneSet().k.includes(r.key)) continue
    remFired.k[r.key] = 1
    buzz([200, 100, 200, 100, 300])
    if (D.remNotify && 'Notification' in window && Notification.permission === 'granted') {
      const opt = { body: r.text, tag: 'rem-' + r.key, renotify: true, icon: 'icons/icon-192.png', vibrate: [200, 100, 200] }
      try { navigator.serviceWorker && navigator.serviceWorker.ready ? navigator.serviceWorker.ready.then((g) => g.showNotification(`${pad(r.h)}:${pad(r.mi)} 仕事記録`, opt)).catch(() => new Notification(r.text, opt)) : new Notification(r.text, opt) } catch (e) { /* 出せない端末 */ }
    }
  }
  remRender()
}
async function remAskNotify() {
  if (!('Notification' in window)) { flash('この端末では通知が使えません'); return }
  const p = await Notification.requestPermission()
  D.remNotify = p === 'granted'; save()
  flash(p === 'granted' ? '通知を許可しました（アプリが動いているあいだだけ鳴ります）' : '通知は許可されませんでした（画面の表示と振動だけで知らせます）'); render()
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
  ;({ who: vWho, home: vHome, step: vStep, log: vLog, set: vSet, when: vWhen, free: vFree, edit: vEdit }[v] || vWho)()
}
function vWho() {
  $app.append(el('h2', { text: 'だれの記録ですか' }), flashEl())
  $app.append(whenBtn('who'))
  for (const o of D.open || []) {
    const min = Math.max(1, Math.round((Date.now() - o.t) / 60000))
    $app.append(btn(`収まった：${o.p ? o.p + ' ' : ''}${o.b}（${min}分）`, () => settle(o), 'flag'))
  }
  const g = el('div', { class: 'grid' })
  g.append(btn('全体', () => { S.who = ALL; S.view = 'home'; render() }, 'wide big'))
  for (const p of persons()) g.append(btn(p, () => { S.who = p; S.view = 'home'; S.flash = ''; render() }, 'big'))
  if (!persons().length) $app.append(el('div', { class: 'note', text: '利用者の記号がまだありません。「設定・Excel」で、記号を入れてください（なくても「全体」で記録できます）。' }))
  $app.append(g, el('div', { class: 'grid one', style: 'margin-top:14px' }, btn(`きょうの記録　${pick('today').length} 件`, () => { S.view = 'log'; S.undo = 0; render() }, 'sm'), btn('設定・Excel', () => { S.view = 'set'; render() }, 'sm')))
}
function vHome() {
  const g = el('div', { class: 'grid' })
  $app.append(btn(`◀ ${cur() === ALL ? '全体' : cur()}　（変える）`, () => { S.view = 'who'; S.flash = ''; render() }, 'big'), flashEl())
  // 収まった
  for (const o of D.open || []) {
    const min = Math.max(1, Math.round((Date.now() - o.t) / 60000))
    $app.append(btn(`収まった：${o.p ? o.p + ' ' : ''}${o.b}（${min}分）`, () => settle(o), 'flag'))
  }
  $app.append(whenBtn('home'))
  const all = cats(), ai = all.findIndex(isBeh)
  const open = (c) => { S.cat = c; S.picks = []; S.flash = ''; if (!c.steps.length) { finish(c, []); return } S.view = 'step'; render() }
  if (ai >= 0) g.append(btn(catLabel(all[ai]), () => open(all[ai]), 'red'))
  all.forEach((c, i) => { if (i !== ai) g.append(btn(c.name, () => open(c), c.flagOnly || c.always ? 'flag' : '')) })
  $app.append(g, el('div', { class: 'grid one', style: 'margin-top:14px' }, btn('自由入力（文字を打つ）', () => { S.free = { mode: 'memo', text: '', flag: false }; S.view = 'free'; S.flash = ''; render() }, 'big'), btn(`きょうの記録（直す・消す）　${pick('today').length} 件`, () => { S.view = 'log'; S.undo = 0; render() }, 'sm'), btn('設定・Excel', () => { S.view = 'set'; render() }, 'sm')))
}
function vStep() {
  const c = S.cat, k = S.picks.length
  const rl = hasRoles(c) ? roleLabel((c.roles || [])[k]) : ''
  $app.append(el('h2', { text: `${catLabel(c)}${c.steps.length > 1 ? `　${k + 1}/${c.steps.length}` : ''}${c.whole ? '' : '　' + cur()}${rl ? '　' + rl : ''}` }), flashEl())
  let opts = c.steps[k]
  if (opts === TARGET) opts = persons().filter((x) => x !== cur()).concat(['職員'])
  $app.append(whenBtn('step'))
  const g = el('div', { class: 'grid' })
  for (const o of opts) g.append(btn(optText(o), () => { S.picks.push(o); if (S.picks.length >= c.steps.length) finish(c, S.picks); else { buzz(15); render() } }, optFlag(o) ? 'flag' : ''))
  $app.append(g, el('div', { class: 'grid one', style: 'margin-top:14px' }, btn('その他（文字を打つ）', () => { S.free = { mode: 'step', text: '', flag: false }; S.view = 'free'; S.flash = ''; render() }, 'sm'), btn(k > 0 ? '◀ ひとつ前' : '◀ もどる', () => { if (k > 0) S.picks.pop(); else { S.view = 'home'; S.cat = null } render() }, 'sm')))
}
function vLog() {
  $app.append(el('h2', { text: 'きょうの記録' }), flashEl())
  const rows = pick('today').slice().sort((a, b) => b.t - a.t)
  if (!rows.length) $app.append(el('div', { class: 'note', text: 'きょうの記録は、まだありません' }))
  for (const r of rows) $app.append(el('div', { class: 'row tap' + (r.flag ? ' flag' : '') + (r.s ? ' sent' : ''), on: () => { S.editId = r.id; S.view = 'edit'; S.flash = ''; render() } }, el('small', { text: (r.p ? r.p + '　' : '') + hm(r.t) + ' ' }), (r.s ? '' : '・') + body(r) + (r.flag ? ' ★要追記' : ''), el('small', { text: '　✎' })))
  $app.append(el('div', { class: 'note', text: '・は、まだ Excel に出していないもの。行をタップすると、時刻や文字を直したり、消したりできます' }),
    el('div', { class: 'grid one' }, btn(S.undo ? 'もう一度押すと、直前の記録を取り消します' : '直前を取り消す', undoLast, 'sm'), btn('◀ もどる', () => { S.view = S.who ? 'home' : 'who'; render() }, 'sm')))
}

// ---------- 記録の時刻（あとから記録するとき）・自由入力・記録の直し ----------
function whenBtn(back) {
  return btn(S.when ? `記録の時刻：${hm(S.when)}（いまではない）` : '記録の時刻：いま（変えるにはここ）', () => { S.back = back; S.view = 'when'; render() }, S.when ? 'flag sm' : 'sm')
}
function setWhen(ms) { S.when = ms; S.view = S.back || 'home'; S.flash = ms ? `記録の時刻を ${hm(ms)} にしました（次の 1 件だけ）` : '記録の時刻を、いまに戻しました'; render() }
function parseTimeIn(v, base) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v || ''); if (!m) return null
  const d = new Date(base); d.setHours(+m[1], +m[2], 0, 0); return d.getTime()
}
function vWhen() {
  $app.append(el('h2', { text: '記録の時刻（次の 1 件だけ）' }), flashEl())
  const g = el('div', { class: 'grid' })
  g.append(btn('いま', () => setWhen(null), 'wide big'))
  for (const m of [5, 10, 15, 30, 60, 120]) g.append(btn(`${m} 分前`, () => setWhen(Date.now() - m * 60000), 'big'))
  const inp = el('input', { type: 'time', value: hm(S.when || Date.now()) })
  $app.append(g, el('label', { text: '時刻を指定（きょうの時刻。いまより先なら、きのうの時刻になります）' }), inp,
    el('div', { class: 'grid one', style: 'margin-top:10px' }, btn('この時刻にする', () => {
      let t = parseTimeIn(inp.value, Date.now()); if (t === null) { flash('時刻を入れてください'); return }
      if (t > Date.now() + 60000) t -= 86400000
      setWhen(t)
    }, 'big'), btn('◀ もどる', () => { S.view = S.back || 'home'; render() }, 'sm')))
}
function vFree() {
  const F = S.free || { mode: 'memo', text: '', flag: false }
  const inStep = F.mode === 'step'
  const title = inStep ? `${catLabel(S.cat)}　${cur()}　その他（文字を打つ）` : `自由入力　${cur() === ALL ? '全体' : cur()}`
  $app.append(el('h2', { text: title }), flashEl())
  const ta = el('textarea', { spellcheck: 'false', style: 'min-height:' + (inStep ? '80' : '160') + 'px', maxlength: '300' }); ta.value = F.text
  ta.addEventListener('input', () => { F.text = ta.value })
  const cb = el('input', { type: 'checkbox', style: 'width:auto;margin-right:8px' }); cb.checked = !!F.flag
  cb.addEventListener('change', () => { F.flag = cb.checked })
  const done = () => {
    const t = ta.value.trim().slice(0, 300)
    if (!t) { flash('文字を入れてください'); return }
    if (inStep) {
      S.picks.push(F.flag ? { t, flag: true } : t); S.free = null
      if (S.picks.length >= S.cat.steps.length) finish(S.cat, S.picks); else { S.view = 'step'; render() }
      return
    }
    const rec = { id: newId(), t: eventTime(), p: cur() === ALL ? '' : cur(), c: '自由記入', v: [t], flag: !!F.flag }
    S.when = null; S.free = null; D.log.push(rec); save(); buzz(40)
    S.who = ''; S.view = 'who'; S.flash = `記録しました：${line(rec)}`; render()
  }
  $app.append(ta, el('label', { style: 'display:flex;align-items:center' }, cb, '★要追記（あとで書き足す印）'),
    el('div', { class: 'note', text: '利用者さんの名前は書かず、記号（A1 など）で書いてください。' }),
    el('div', { class: 'grid one', style: 'margin-top:10px' }, whenBtn('free'), btn('記録する', done, 'big'), btn('◀ もどる', () => { S.free = null; S.view = inStep ? 'step' : 'home'; render() }, 'sm')))
}
function vEdit() {
  const r = D.log.find((x) => x.id === S.editId)
  if (!r) { S.view = 'log'; render(); return }
  $app.append(el('h2', { text: '記録を直す' }), flashEl(), el('div', { class: 'row' }, line(r)))
  const di = el('input', { type: 'date', value: ymd(r.t) }), ti = el('input', { type: 'time', value: hm(r.t) })
  const free = r.c === '自由記入'
  const ta = el('textarea', { spellcheck: 'false', style: 'min-height:100px', maxlength: '300' }); ta.value = (r.v || []).join('・')
  const cb = el('input', { type: 'checkbox', style: 'width:auto;margin-right:8px' }); cb.checked = !!r.flag
  const save1 = () => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(di.value), tm = /^(\d{1,2}):(\d{2})$/.exec(ti.value)
    if (!m || !tm) { flash('日付と時刻を入れてください'); return }
    const t = new Date(+m[1], +m[2] - 1, +m[3], +tm[1], +tm[2], 0).getTime()
    r.t = t
    if (free) { const x = ta.value.trim().slice(0, 300); if (!x) { flash('文字を入れてください'); return } r.v = [x] }
    r.flag = cb.checked
    const o = (D.open || []).find((x) => x.id === r.id); if (o) o.t = t
    if (r.c === '収束' && r.ref) { const src = D.log.find((x) => x.id === r.ref); if (src) r.dur = Math.max(1, Math.round((t - src.t) / 60000)) }
    for (const x of D.log) if (x.c === '収束' && x.ref === r.id) { x.dur = Math.max(1, Math.round((x.t - t) / 60000)); x.s = 0 }
    r.s = 0                                   // 直したので、「まだ送っていない」に戻す（次の Excel に入る）
    save(); S.flash = `直しました：${line(r)}`; S.view = 'log'; render()
  }
  const del = () => {
    if (!confirm('この記録を消します。よろしいですか？')) return
    D.log = D.log.filter((x) => x !== r); D.open = (D.open || []).filter((x) => x.id !== r.id)
    save(); S.flash = '記録を消しました'; S.view = 'log'; render()
  }
  $app.append(el('label', { text: '日付' }), di, el('label', { text: '時刻' }), ti)
  if (free) $app.append(el('label', { text: '内容（自由入力）' }), ta)
  $app.append(el('label', { style: 'display:flex;align-items:center;margin-top:12px' }, cb, '★要追記'),
    el('div', { class: 'note', text: '直すと「まだ送っていない」に戻り、次の Excel にも入ります。送り済みの Excel と二重になるので、Teams 側の古い行は消してください。' }),
    el('div', { class: 'grid one', style: 'margin-top:10px' }, btn('直したものを保存', save1, 'big'), btn('この記録を消す', del, 'sm'), btn('◀ もどる', () => { S.view = 'log'; render() }, 'sm')))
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
  // 1.5 リマインド
  const rta = el('textarea', { spellcheck: 'false', style: 'min-height:130px', placeholder: '7:30 薬を飲む\n平日 8:00 申し送り\n月水金 14:30 面会の準備' }); rta.value = D.remText || ''
  const rl = parseRem(rta.value)
  $app.append(el('h2', { text: 'リマインド（画面に出す）' }),
    el('label', { text: '1 行に 1 件：「7:30 薬を飲む」「平日 8:00 申し送り」「土日 9:00 …」「月水金 14:30 …」' }), rta,
    el('div', { class: 'grid' }, btn('リマインドを保存', () => { D.remText = rta.value.slice(0, 4000); save(); flash(`リマインドを保存しました（${parseRem(D.remText).length} 件）`); render() }, 'big'),
      btn(D.remNotify && 'Notification' in window && Notification.permission === 'granted' ? '通知：入（動いているあいだ）' : '通知を許可する', remAskNotify, 'sm')),
    el('div', { class: 'note', text: `いま ${rl.length} 件。時刻を過ぎて「済」を押していないものが、画面の上に出ます（きょうの分だけ。日が変わると戻ります）。アプリが開いている（裏に回っていてもまだ動いている）あいだは、時刻に振動し、許可すれば通知も出ます。閉じているあいだは鳴らせません（PWA の決まり）。大事な予定は、カレンダーや時計のアラームにも入れてください。` }))
  // 2 設定ファイル
  $app.append(el('h2', { text: '設定ファイル（複数のスマホで同じ設定に）' }), grid(
    btn('設定を書き出す（ボタン・記号）', exportSettings, 'big'),
    btn('設定ファイルを読み込む', importSettings, 'sm')),
    el('div', { class: 'note', text: '1 台で設定して「書き出す」→ Teams などで他のスマホに送り、そのスマホで「読み込む」。置きかえるのは設定だけで、記録は変わりません。ファイル名の頭・リマインド・バイブ・送り方も、いっしょに入ります。' }))
  // 3 その他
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
render(); remCheck()
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); remCheck() } })
// ---------- 戻る操作（1.6.0）：どの画面でもトップへ。記録の途中なら確認。トップで 2 回続けて戻ると、終了の確認 ----------
const unsaved = () => (S.view === 'step' && S.picks.length > 0) || (S.view === 'free' && !!S.free && !!String(S.free.text || '').trim())
let backAt = 0, leaving = false
function toTop() { S.cat = null; S.picks = []; S.free = null; S.who = ''; S.view = 'who'; S.flash = ''; S.undo = 0; render() }
function onBack() {
  if (leaving) return
  const guard = () => history.pushState({ g: 1 }, '')
  if (S.view !== 'who') {
    if (unsaved() && !confirm('保存していない記録があります。\n破棄して、トップへ戻りますか？')) { guard(); return }
    guard(); toTop(); return
  }
  const now = Date.now()
  if (now - backAt < 4000) {
    if (confirm('アプリを終了しますか？')) { leaving = true; history.back(); return }   // 履歴の先頭なら、アプリが閉じる
    backAt = 0; guard(); return
  }
  backAt = now; guard(); flash('もう一度「戻る」を押すと、終了の確認が出ます')
}
if (!(history.state && history.state.g === 1)) { history.replaceState({ g: 0 }, ''); history.pushState({ g: 1 }, '') }
window.addEventListener('popstate', onBack)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
