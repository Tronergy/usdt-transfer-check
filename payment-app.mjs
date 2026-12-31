import { readPayment } from './payment.mjs'
import { describe, texts } from './payment-texts.mjs'

const $ = (id) => document.getElementById(id)
const line = (tag, text, className = '') => Object.assign(document.createElement(tag), { textContent: text, className })
const link = (text, href) => Object.assign(line('a', text), { href })
const outside = (text, href) => Object.assign(link(text, href), { target: '_blank', rel: 'noopener' })

const view = $('payment-view')
const sendView = $('transfer')
const sendTitle = document.title
let lang = 'en'
let shown = null
let activeCheck = null

function draw(page) {
  const rows = document.createElement('dl')
  for (const [label, value] of page.rows) {
    const row = document.createElement('div')
    row.append(line('dt', label, label.length < 30 ? 'label' : ''), line('dd', value))
    rows.append(row)
  }
  const gateways = page.gateways.map(({ name, answer, lines, links }) => {
    const block = line('div', '', 'gateway')
    const title = line('h4', name)
    title.append(line('span', answer))
    const sources = document.createElement('div')
    sources.append(...links.map(([text, href]) => outside(text, href)))
    block.append(title, ...lines.map((text) => line('p', text)), sources)
    return block
  })
  $('payment-result').replaceChildren(
    line('h2', page.title), ...page.lines.map((text) => line('p', text)),
    ...(page.rows.length ? [rows] : []),
    ...(gateways.length ? [line('h3', texts[lang].gatewaysTitle), line('p', texts[lang].gatewaysHint, 'hint'), ...gateways] : []),
  )
}

function drawResult() {
  if (shown) draw(describe(shown.payment, shown.order, lang))
  else $('payment-result').replaceChildren(line('p', texts[lang].start))
}

function drawTexts() {
  const t = texts[lang]
  const [heading, network] = t.heading
  const title = view.querySelector('h1')
  title.replaceChildren(`${heading} `, line('span', network))
  const other = lang === 'zh' ? 'en' : 'zh'
  const change = link(other === 'zh' ? '中文' : 'English', `#payment&lang=${other}`)
  change.lang = other
  change.onclick = (event) => {
    event.preventDefault()
    lang = other
    drawTexts()
    if (activeCheck) $('payment-result').replaceChildren(line('p', texts[lang].reading))
    else drawResult()
  }
  view.querySelector('.lead').replaceChildren(`${t.lead} `, link(t.switchView, '#'), ' · ', change)
  $('tx-label').textContent = t.txLabel
  $('tx').placeholder = t.txPlaceholder
  $('order-label').textContent = t.amountLabel
  $('payment-check').textContent = t.button
  $('payment-privacy').textContent = t.privacy
  $('payment-result-label').textContent = t.resultLabel
  $('payment-footer').textContent = t.footer
  document.title = t.title
  document.documentElement.lang = lang
}

async function check() {
  const txid = $('tx').value.trim()
  const order = $('order').value.trim()
  const current = Symbol()
  activeCheck = current
  shown = null
  $('payment-check').disabled = true
  $('payment-result').replaceChildren(line('p', texts[lang].reading))
  if ($('payment-result').getBoundingClientRect().top > window.innerHeight / 2) $('payment-result-label').scrollIntoView({ block: 'start' })
  try {
    const payment = txid ? await readPayment(txid) : { status: 'no_id' }
    if (activeCheck !== current) return
    shown = { payment, order }
    drawResult()
  } catch {
    if (activeCheck === current) $('payment-result').replaceChildren(...texts[lang].crashed.map((text, index) => line(index ? 'p' : 'h2', text)))
  } finally {
    if (activeCheck === current) {
      activeCheck = null
      $('payment-check').disabled = false
    }
  }
}

// #tx=ID&amount=100&lang=zh. The part after # stays in the browser: no web server gets it.
function open() {
  const link = new URLSearchParams(location.hash.slice(1))
  const isPayment = link.has('payment') || link.has('tx')
  sendView.hidden = isPayment
  view.hidden = !isPayment
  if (!isPayment) {
    document.title = sendTitle
    document.documentElement.lang = 'en'
    return
  }
  const wanted = link.get('lang') ?? navigator.language
  lang = /^zh/i.test(wanted) ? 'zh' : 'en'
  activeCheck = null
  shown = null
  $('payment-check').disabled = false
  $('tx').value = link.get('tx') ?? ''
  $('order').value = link.get('amount') ?? ''
  drawTexts()
  drawResult()
  if (link.get('tx')) check()
}

$('payment-form').oninput = () => {
  activeCheck = null
  shown = null
  $('payment-check').disabled = false
  drawResult()
}
$('payment-form').onsubmit = (event) => {
  event.preventDefault()
  check()
}
window.addEventListener('hashchange', open)
open()
