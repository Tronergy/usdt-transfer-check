import { checkTransfer } from './transfer.mjs'

const $ = (id) => document.getElementById(id)
const line = (tag, text) => Object.assign(document.createElement(tag), { textContent: text })
const number = (value) => value.toLocaleString('en-US')

export function lines(result) {
  const out = []
  if (result.problems.length > 0) out.push(['h2', 'Do not send yet'], ...result.problems.map((text) => ['p', text]))
  else if (result.unknown.length > 0) out.push(['h2', 'Not everything could be read'], ['p', 'Try again in a minute. Do not send on a guess.'])
  else out.push(['h2', 'No problem found'])
  if (result.problems.length && result.unknown.length) out.push(['p', 'Not everything could be read. Check again before sending.'])
  if (result.receiverHoldsUsdt === false) out.push(['p', 'The receiver holds no USDT, so this transfer needs about twice the energy.'])
  return out
}

function details(result) {
  const list = document.createElement('dl')
  function add(label, value) {
    const row = document.createElement('div')
    row.append(line('dt', label), line('dd', value))
    list.append(row)
  }
  if (result.energy) {
    const energy = (value) => value == null ? 'Unknown' : number(value)
    add('Receiver holds USDT', result.receiverHoldsUsdt == null ? 'Unknown' : result.receiverHoldsUsdt ? 'Yes' : 'No')
    add('Energy needed', energy(result.energy.needed))
    add('Energy available', energy(result.energy.there))
    add('Estimated burn', result.burnTrx == null ? 'Unknown' : result.burnTrx === 0 ? '0 TRX' : `Up to ${result.burnTrx} TRX`)
  }
  if (result.rent) add(`Rent ${number(result.rent.energy)} energy`, `${result.rent.trx} TRX`)
  return list
}

const initialMessage = $('result').firstElementChild
let activeCheck = null

$('form').oninput = () => {
  activeCheck = null
  $('check').disabled = false
  $('result').replaceChildren(initialMessage)
}

$('form').onsubmit = async (event) => {
  event.preventDefault()
  const check = Symbol()
  activeCheck = check
  $('check').disabled = true
  $('result').replaceChildren(line('p', 'Reading TRON nodes…'))
  if ($('result').getBoundingClientRect().top > window.innerHeight / 2) {
    $('result-label').scrollIntoView({ block: 'center' })
  }
  try {
    const result = await checkTransfer({ from: $('from').value.trim(), to: $('to').value.trim(), amount: $('amount').value.trim(), source: 'github-pages' })
    if (activeCheck !== check) return
    $('result').replaceChildren(...lines(result).map(([tag, text]) => line(tag, text)))
    if (result.energy || result.rent) $('result').append(details(result))
    if (result.rent) {
      $('result').append(
        line('p', 'Tronergy offers this rental. Other sellers may charge different prices.'),
        Object.assign(line('a', 'Open the energy order ↗'), { href: result.rent.order, target: '_blank', rel: 'noopener' }),
      )
    }
  } catch {
    if (activeCheck === check) $('result').replaceChildren(line('h2', 'Check failed'), line('p', 'Try again before sending.'))
  } finally {
    if (activeCheck === check) $('check').disabled = false
  }
}
