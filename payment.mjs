// Did a USDT (TRC-20) payment on TRON arrive, how much is missing, and what do open source gateways do with it?
// Read-only, no key, no dependencies. Node.js 22 and browsers. MIT licence.
// The nodes get the transaction ID and, for the freeze check, the receiver found in it. They never get the order amount.
// Nothing here says that an order is paid. Compare the receiver with your address and accept each ID only once.

export const NODES = ['https://tron-rpc.publicnode.com', 'https://api.trongrid.io']
export const USDT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'
const USDT_HEX = 'a614f803b6fd780986a42c78ec9c7f77e6ded13c'
// GasFree transfers. BEpusdt reads this one contract besides USDT itself.
const GASFREE_HEX = '39dd12a54e2bab7c82aa14a1e158b34263d2d510'
const TRANSFER = 'ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const LETTERS = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const DECIMALS = 6

// TRC-20 withdrawal fees read on 31 December 2026 from the public addresses of the exchanges:
// CoinTR, DigiFinex, Korbit and WhiteBIT 1, Poloniex 1.2, MAX 3, Independent Reserve 4, Backpack 5.1 USDT.
export const WITHDRAWAL_FEES = ['1', '1.2', '3', '4', '5.1']

/** "25.50" as millionths of a USDT, or null. Never goes through a floating point number. */
export function parseUsdt(text) {
  const match = /^(\d{1,12})(?:\.(\d{1,6}))?$/.exec(String(text ?? '').trim())
  return match ? BigInt(match[1]) * 1_000_000n + BigInt((match[2] ?? '').padEnd(DECIMALS, '0')) : null
}

export function formatUsdt(units) {
  const fraction = (units % 1_000_000n).toString().padStart(DECIMALS, '0').replace(/0+$/, '')
  return `${units / 1_000_000n}${fraction && `.${fraction}`}`
}

const decimalsOf = (units) => formatUsdt(units).split('.')[1]?.length ?? 0
const cut = (units, decimals) => units - units % 10n ** BigInt(DECIMALS - decimals)
const round = (units, decimals) => cut(units + 10n ** BigInt(DECIMALS - decimals) / 2n, decimals)

function positive(name, text) {
  const units = parseUsdt(text)
  if (!units) throw new TypeError(`${name} must be a string like "25.50", above 0, with at most 6 decimals`)
  return units
}

/**
 * Both amounts are strings.
 * result: full, short or more. difference: a string without a sign.
 * cause: withdrawal_fee, decimals_dropped or unknown. A cause fits the numbers, it is no proof. null when the amount is full.
 */
export function compareAmounts(order, received) {
  const wanted = positive('order', order)
  const got = parseUsdt(received)
  if (got === null) throw new TypeError('received must be a string like "25.50"')
  if (got === wanted) return { result: 'full', difference: '0', cause: null }
  if (got > wanted) return { result: 'more', difference: formatUsdt(got - wanted), cause: 'unknown' }
  const difference = formatUsdt(wanted - got)
  const dropped = got > 0n && decimalsOf(got) < decimalsOf(wanted) && cut(wanted, decimalsOf(got)) === got
  const cause = got > 0n && WITHDRAWAL_FEES.includes(difference) ? 'withdrawal_fee' : dropped ? 'decimals_dropped' : 'unknown'
  return { result: 'short', difference, cause }
}

const EPUSDT = 'https://github.com/GMWalletApp/epusdt/blob/v2.1.10/src/model/'
const BEPUSDT = 'https://github.com/v03413/BEpusdt/blob/v1.24.4/app/'
const TOKENPAY = 'https://github.com/LightCountry/TokenPay/blob/v1.2.0/src/TokenPay/'
const BTCPAY = 'https://github.com/btcpayserver/btcpayserver/blob/2868deedd9d911b715fec7306ea9cada36d86bff/BTCPayServer/Services/Invoices/InvoiceEntity.cs'

/**
 * What the amount rule of each gateway does, read in its code on 31 December 2026.
 * answer: accepts, refuses, setting (the owner's settings decide) or open (recorded, the order waits for the rest).
 * Address, time and state of the order must fit too, and this function does not know them.
 * directCall: from readPayment. false when another contract moved the USDT, which BEpusdt does not read.
 */
export function gatewayRules(order, received, { directCall = true } = {}) {
  const wanted = positive('order', order)
  const got = positive('received', received)
  const { result, difference } = compareAmounts(order, received)
  const full = result === 'full'

  const epusdtDecimals = Math.max(2, decimalsOf(wanted))
  const epusdtFits = round(got, epusdtDecimals) === wanted
  const orderDecimals = decimalsOf(wanted)
  const roundOff = round(got, orderDecimals) === wanted
  const hasPrefix = cut(got, epusdtDecimals) === wanted
  const mode = roundOff && hasPrefix ? 'both' : roundOff ? 'round_off' : hasPrefix ? 'has_prefix' : null

  return [
    {
      id: 'epusdt', name: 'epusdt', version: 'v2.1.10',
      answer: full ? 'accepts' : epusdtFits ? 'setting' : 'refuses',
      rule: full ? 'full' : epusdtFits ? 'epusdt_rounds' : 'epusdt_differs',
      manual: epusdtFits ? 'epusdt_can' : 'epusdt_cannot',
      values: { decimals: epusdtDecimals },
      ruleUrl: `${EPUSDT}data/order_data.go#L94-L98`,
      manualUrl: `${EPUSDT}service/manual_payment_verify.go#L1093-L1111`,
    },
    {
      id: 'bepusdt', name: 'BEpusdt', version: 'v1.24.4',
      answer: !directCall ? 'refuses' : full ? 'accepts' : mode ? 'setting' : 'refuses',
      rule: !directCall ? 'bepusdt_contract' : full ? 'full' : mode ? `bepusdt_${mode}` : 'bepusdt_differs',
      manual: 'bepusdt',
      values: {},
      ruleUrl: directCall ? `${BEPUSDT}task/transfer.go#L413-L455` : `${BEPUSDT}task/tron.go#L263-L334`,
      manualUrl: `${BEPUSDT}handler/admin/order.go#L188-L231`,
    },
    {
      id: 'tokenpay', name: 'TokenPay', version: 'v1.2.0',
      answer: full ? 'accepts' : 'setting',
      rule: full ? 'full' : result === 'short' ? 'tokenpay_short' : 'tokenpay_more',
      manual: 'tokenpay',
      values: { difference },
      ruleUrl: `${TOKENPAY}BgServices/OrderCheckTRC20Service.cs#L109-L143`,
      manualUrl: `${TOKENPAY}Controllers/AdminController.cs#L160-L179`,
    },
    {
      id: 'btcpay', name: 'BTCPay USDt', version: '0.7.11',
      answer: result === 'short' ? 'open' : 'accepts',
      rule: full ? 'full' : result === 'short' ? 'btcpay_short' : 'btcpay_more',
      manual: 'btcpay',
      // The store tolerance in percent that would accept this payment, rounded up to two decimals.
      values: { tolerance: result === 'short' ? formatUsdt((((wanted - got) * 10_000n + wanted - 1n) / wanted) * 10_000n) : '0' },
      ruleUrl: `${BTCPAY}#L406-L423`,
      manualUrl: `${BTCPAY}#L819-L827`,
    },
  ]
}

const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
const toBytes = (hex) => Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16))
const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))

/** 40 hex digits to a T... address. */
async function toAddress(hex) {
  const body = `41${hex}`
  const checksum = toHex((await sha256(await sha256(toBytes(body)))).subarray(0, 4))
  let number = BigInt(`0x${body}${checksum}`)
  let address = ''
  for (; number > 0n; number /= 58n) address = LETTERS[Number(number % 58n)] + address
  return address
}

async function readTransfers(info) {
  const transfers = []
  const others = new Set()
  for (const log of info.log ?? []) {
    if (log.topics?.[0] !== TRANSFER || log.topics.length !== 3 || !/^[0-9a-f]{64}$/.test(log.data ?? '')) continue
    const contract = log.address.slice(-40)
    if (contract !== USDT_HEX) { others.add(contract); continue }
    const [from, to] = await Promise.all(log.topics.slice(1).map((topic) => toAddress(topic.slice(-40))))
    transfers.push({ from, to, amount: formatUsdt(BigInt(`0x${log.data}`)), frozen: null })
  }
  return { transfers, others: await Promise.all([...others].map(toAddress)) }
}

/**
 * Reads one transaction. status:
 *   bad_id       not 64 hex digits
 *   not_found    every node answered, and none knows the ID
 *   node_silent  no node knows it, but at least one gave no answer: nothing is known
 *   failed       the transaction failed, no USDT moved
 *   no_usdt      it succeeded but moved no USDT. otherToken: TRX, TRC-10, the contract of another token, or null
 *   not_final    USDT moved in a block that can still be replaced
 *   final        USDT moved, and the block is final
 * directCall: the transaction calls USDT itself or the GasFree contract.
 * transfers: { from, to, amount, frozen }. frozen is true, false, or null when it was not read. It is about the receiver.
 */
export async function readPayment(txid, { nodes = NODES, fetch: fetchImpl = (...input) => fetch(...input) } = {}) {
  const id = String(txid ?? '').trim().replace(/^0x/i, '').toLowerCase()
  const empty = { txid: id, transfers: [], otherToken: null, failure: null, directCall: null }
  if (!/^[0-9a-f]{64}$/.test(id)) return { ...empty, status: 'bad_id' }

  const post = async (node, path, body) => {
    const response = await fetchImpl(node + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return response.json()
  }
  // An unknown ID is answered with {}. Anything else without this ID is no answer.
  const lookUp = async (node, path, key) => {
    const answer = await post(node, path, { value: id })
    if (answer?.[key] === id) return answer
    if (answer && typeof answer === 'object' && Object.keys(answer).length === 0) return null
    throw new Error('unclear answer')
  }

  let info = null
  let final = false
  let source = null
  let silent = false
  for (const node of nodes) {
    try {
      const solid = await lookUp(node, '/walletsolidity/gettransactioninfobyid', 'id')
      if (solid) { info = solid; final = true; source = node; break }
      const newest = info ? null : await lookUp(node, '/wallet/gettransactioninfobyid', 'id')
      if (newest) { info = newest; source = node }
    } catch {
      silent = true
    }
  }
  if (!info) return { ...empty, status: silent ? 'node_silent' : 'not_found' }

  const result = { ...empty, final, blockTime: info.blockTimeStamp ?? null, directCall: [USDT_HEX, GASFREE_HEX].includes(info.contract_address?.slice(-40)) }
  const code = info.receipt?.result
  if (info.result === 'FAILED' || (code && code !== 'SUCCESS')) return { ...result, status: 'failed', failure: code ?? 'FAILED' }

  const { transfers, others } = await readTransfers(info)
  if (transfers.length === 0) {
    let otherToken = others[0] ?? null
    if (!otherToken) {
      try {
        const type = (await lookUp(source, '/wallet/gettransactionbyid', 'txID'))?.raw_data?.contract?.[0]?.type
        otherToken = { TransferContract: 'TRX', TransferAssetContract: 'TRC-10' }[type] ?? null
      } catch { /* The kind of transaction only makes the answer more helpful. */ }
    }
    return { ...result, status: 'no_usdt', otherToken }
  }

  const receivers = [...new Set(transfers.map((transfer) => transfer.to))]
  if (receivers.length <= 3) {
    for (const receiver of receivers) {
      const frozen = await isFrozen(receiver, nodes, post)
      for (const transfer of transfers) if (transfer.to === receiver) transfer.frozen = frozen
    }
  }
  return { ...result, status: final ? 'final' : 'not_final', transfers }
}

async function isFrozen(address, nodes, post) {
  let number = 0n
  for (const letter of address) number = number * 58n + BigInt(LETTERS.indexOf(letter))
  const parameter = number.toString(16).padStart(50, '0').slice(2, 42).padStart(64, '0')
  for (const node of nodes) {
    try {
      const answer = await post(node, '/wallet/triggerconstantcontract', { owner_address: address, contract_address: USDT, function_selector: 'isBlackListed(address)', parameter, visible: true })
      const value = answer.constant_result?.[0]
      if (answer.result?.result && /^[0-9a-f]{64}$/i.test(value ?? '')) return BigInt(`0x${value}`) !== 0n
    } catch { /* Ask the next node. */ }
  }
  return null
}
