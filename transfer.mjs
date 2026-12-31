// Read-only check before a USDT (TRC-20) transfer on TRON. It cannot sign or send, and it takes no key.
// No dependencies. Works in Node.js 22 and in browsers.

const NODES = ['https://tron-rpc.publicnode.com', 'https://api.trongrid.io']
const USDT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'
const RATE = 'https://apiv2.tronergy.io/api/relayer_tron/public/rate?energy='
const LETTERS = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const BANDWIDTH = 345 // bytes of a USDT transfer to plan for

const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))

/** The 20 bytes of the address in hex, or null when the address or its checksum is wrong. */
export async function addressToHex(address) {
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address ?? '')) return null
  let number = 0n
  for (const letter of address) number = number * 58n + BigInt(LETTERS.indexOf(letter))
  const hex = number.toString(16).padStart(50, '0')
  if (hex.length !== 50 || !hex.startsWith('41')) return null
  const body = Uint8Array.from(hex.slice(0, 42).match(/../g), (pair) => parseInt(pair, 16))
  const checksum = toHex((await sha256(await sha256(body))).subarray(0, 4))
  return checksum === hex.slice(42) ? hex.slice(2, 42) : null
}

export function parseUnits(text) {
  const match = /^(\d{1,12})(?:\.(\d{1,6}))?$/.exec(text ?? '')
  return match ? BigInt(match[1]) * 1_000_000n + BigInt((match[2] ?? '').padEnd(6, '0')) : null
}

const show = (units) => `${units / 1_000_000n}.${(units % 1_000_000n).toString().padStart(6, '0')}`
const word = (hex) => hex.padStart(64, '0')

export async function checkTransfer({ from, to, amount, source = 'agent-skill' }, fetchImpl = (...input) => fetch(...input)) {
  const problems = []
  const units = parseUnits(amount)
  const [fromHex, toHexAddress] = await Promise.all([addressToHex(from), addressToHex(to)])
  if (!fromHex) problems.push('The sender is not a valid TRON address.')
  if (!toHexAddress) problems.push('The receiver is not a valid TRON address. Copy it again, do not correct it by hand.')
  if (!units) problems.push('The amount is not valid. Write it like 25.50, with at most 6 decimals.')
  if (from === to) problems.push('Sender and receiver are the same address.')
  if (to === USDT) problems.push('The receiver is the USDT contract. Money sent there is lost.')
  if (problems.length > 0) return { ok: false, problems, unknown: [] }

  const post = async (path, body) => {
    let last
    for (const node of NODES) {
      try {
        const response = await fetchImpl(node + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return await response.json()
      } catch (error) {
        last = new Error(`${node}${path}: ${error.message}`)
      }
    }
    throw last
  }
  const call = (selector, parameter) => post('/wallet/triggerconstantcontract', { owner_address: from, contract_address: USDT, function_selector: selector, parameter, visible: true })
  const ask = async (selector, addressHex) => {
    const answer = await call(selector, word(addressHex))
    if (!answer.result?.result || !/^[0-9a-f]{64}$/i.test(answer.constant_result?.[0] ?? '')) throw new Error('The node could not read the USDT contract.')
    return BigInt(`0x${answer.constant_result[0]}`)
  }
  const balance = (addressHex) => ask('balanceOf(address)', addressHex)

  const unknown = []
  const read = async (name, work) => {
    try { return await work() } catch (error) { unknown.push(`${name}: ${error.message}`); return null }
  }
  const senderUsdt = await read('USDT of the sender', () => balance(fromHex))
  const receiverUsdt = await read('USDT of the receiver', () => balance(toHexAddress))
  // USDT can be sent to a frozen address and is then stuck there. The contract stops only a frozen sender.
  const senderFrozen = await read('freeze of the sender', () => ask('isBlackListed(address)', fromHex))
  const receiverFrozen = await read('freeze of the receiver', () => ask('isBlackListed(address)', toHexAddress))
  if (senderFrozen) problems.push('Tether has frozen the sender. It cannot send USDT.')
  if (receiverFrozen) problems.push('Tether has frozen the receiver. USDT sent there is stuck. Do not send.')
  const account = await read('TRX of the sender', () => post('/wallet/getaccount', { address: from, visible: true }))
  const resources = await read('energy of the sender', () => post('/wallet/getaccountresource', { address: from, visible: true }))
  const parameters = await read('network prices', () => post('/wallet/getchainparameters', {}))
  if (senderUsdt !== null && senderUsdt < units) problems.push(`The sender holds ${show(senderUsdt)} USDT, less than the amount.`)

  // The simulation runs the real transfer without sending it.
  const simulated = senderUsdt === null || senderUsdt < units ? null : await read('energy of this transfer', async () => {
    const answer = await call('transfer(address,uint256)', word(toHexAddress) + word(units.toString(16)))
    if (!answer.result?.result || answer.transaction?.ret?.[0]?.ret === 'FAILED' || !answer.energy_used) throw new Error('The simulated transfer failed. One of the addresses may be blocked by the USDT contract.')
    return answer.energy_used
  })
  if (unknown.some((line) => line.includes('simulated transfer failed'))) problems.push('The simulated transfer failed. Do not send.')

  const setting = (key) => parameters?.chainParameter?.find((entry) => entry.key === key)?.value ?? null
  const energyNeeded = simulated ?? (receiverUsdt === null ? null : receiverUsdt > 0n ? 64_285 : 130_285)
  const energyThere = resources && Math.max(0, (resources.EnergyLimit ?? 0) - (resources.EnergyUsed ?? 0))
  const bandwidthThere = resources && Math.max((resources.freeNetLimit ?? 0) - (resources.freeNetUsed ?? 0), (resources.NetLimit ?? 0) - (resources.NetUsed ?? 0))
  const sun = setting('getEnergyFee')
  const energyBurn = energyNeeded === null || energyThere === null || sun === null ? null : Math.max(0, energyNeeded - energyThere) * sun
  const bandwidthBurn = bandwidthThere === null || setting('getTransactionFee') === null ? null : bandwidthThere >= BANDWIDTH ? 0 : BANDWIDTH * setting('getTransactionFee')
  const burnSun = energyBurn === null || bandwidthBurn === null ? null : energyBurn + bandwidthBurn
  const trxSun = account && (account.balance ?? 0)
  if (burnSun !== null && trxSun !== null && trxSun < burnSun) problems.push(`The sender has ${trxSun / 1e6} TRX, and the transfer burns up to ${burnSun / 1e6} TRX now. It would fail and still cost TRX. Get energy or TRX first.`)

  let rent = null
  // Energy helps only a transfer that can pass. The simulation does not notice a frozen receiver.
  const canPass = simulated !== null && senderFrozen === 0n && receiverFrozen === 0n
  if (canPass && energyBurn !== null && energyBurn > 0) {
    rent = await read('energy rental price', async () => {
      const size = energyNeeded <= 65_000 ? 65_000 : 131_000
      const response = await fetchImpl(RATE + size, { signal: AbortSignal.timeout(8_000) })
      const body = await response.json()
      if (!response.ok || body.ok !== true) throw new Error(`HTTP ${response.status}`)
      // The payment for the rental can burn bandwidth too.
      if (!(Number(body.priceTrx) * 1e6 + BANDWIDTH * 1000 < energyBurn)) return null
      return {
        seller: 'Tronergy (it wrote this script; other sellers have other prices)',
        energy: size,
        trx: body.priceTrx,
        quotedAt: body.quotedAt,
        order: `https://dash.tronergy.io/buy?utm_source=${source}&utm_medium=tool&utm_campaign=send-usdt-on-tron#from=${from}&to=${to}`,
      }
    })
  }
  return {
    ok: problems.length === 0 && unknown.length === 0,
    problems,
    unknown,
    amount: show(units),
    receiverHoldsUsdt: receiverUsdt === null ? null : receiverUsdt > 0n,
    energy: { needed: energyNeeded, there: energyThere },
    burnTrx: burnSun === null ? null : burnSun / 1e6,
    suggestedFeeLimitSun: energyNeeded === null || sun === null ? null : Math.ceil(energyNeeded * 1.1) * sun,
    rent,
  }
}
