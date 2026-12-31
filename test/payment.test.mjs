// node --test test/payment.test.mjs   No network: the answers in answers.json were read from a public node on 31 December 2026.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compareAmounts, formatUsdt, gatewayRules, parseUsdt, readPayment } from '../payment.mjs'
import { describe, texts } from '../payment-texts.mjs'

const { transactions, answers } = JSON.parse(readFileSync(new URL('./answers.json', import.meta.url)))
const SOLID = '/walletsolidity/gettransactioninfobyid'
const HEAD = '/wallet/gettransactioninfobyid'

/** A node that gives the saved answers. change(path, answer) can alter one, undefined means no connection. */
function node(change = (path, answer) => answer) {
  const asked = []
  const fetch = async (url, init) => {
    const { pathname, host } = new URL(url)
    const body = JSON.parse(init.body)
    asked.push({ url, body: init.body })
    const answer = change(pathname, structuredClone(answers[`${pathname} ${body.value ?? body.parameter}`] ?? {}), host)
    if (answer === undefined) throw new Error('no connection')
    return { ok: true, status: 200, json: async () => answer }
  }
  return { fetch, asked, nodes: ['https://one.example', 'https://two.example'] }
}
const by = (order, received, options) => Object.fromEntries(gatewayRules(order, received, options).map((gateway) => [gateway.id, gateway]))

test('amounts are exact', () => {
  assert.equal(parseUsdt('0.1') + parseUsdt('0.2'), parseUsdt('0.3'))
  assert.equal(formatUsdt(parseUsdt('999999999999.999999')), '999999999999.999999')
  assert.equal(formatUsdt(parseUsdt('10.10')), '10.1')
  for (const wrong of ['', '1,5', '-1', '1e3', '0.1234567', '.5', 'abc', null]) assert.equal(parseUsdt(wrong), null, String(wrong))
  assert.throws(() => compareAmounts('0', '1'))
  assert.throws(() => gatewayRules('10', '0'))
})

test('full, short, more, and a cause only when the numbers support it', () => {
  assert.deepEqual(compareAmounts('100', '100.00'), { result: 'full', difference: '0', cause: null })
  assert.deepEqual(compareAmounts('100', '99'), { result: 'short', difference: '1', cause: 'withdrawal_fee' })
  assert.deepEqual(compareAmounts('10.1', '10'), { result: 'short', difference: '0.1', cause: 'decimals_dropped' })
  assert.deepEqual(compareAmounts('10.1', '9.8'), { result: 'short', difference: '0.3', cause: 'unknown' })
  assert.deepEqual(compareAmounts('100', '99.000001'), { result: 'short', difference: '0.999999', cause: 'unknown' })
  assert.deepEqual(compareAmounts('1', '0'), { result: 'short', difference: '1', cause: 'unknown' })
  assert.deepEqual(compareAmounts('10', '11'), { result: 'more', difference: '1', cause: 'unknown' })
})

test('epusdt rounds both amounts to its decimals', () => {
  assert.equal(by('100', '100').epusdt.answer, 'accepts')
  assert.equal(by('100', '99.995').epusdt.answer, 'setting')
  assert.equal(by('100', '99.995').epusdt.manual, 'epusdt_can')
  assert.equal(by('100', '99.994999').epusdt.answer, 'refuses')
  assert.equal(by('100', '99').epusdt.manual, 'epusdt_cannot')
  assert.equal(by('1.2345', '1.23449').epusdt.values.decimals, 4)
})

test('BEpusdt: the examples of its own documentation', () => {
  const rule = (order, received) => by(order, received).bepusdt.rule
  assert.equal(rule('99.99', '99.98'), 'bepusdt_differs')
  assert.equal(rule('1.50', '1.50123'), 'bepusdt_both')
  assert.equal(rule('1.50', '1.509'), 'bepusdt_both')
  assert.equal(rule('1.50', '1.51'), 'bepusdt_round_off')
  assert.equal(rule('1.23', '1.239'), 'bepusdt_has_prefix')
  assert.equal(rule('88.5', '88.45'), 'bepusdt_round_off')
  assert.equal(rule('10', '9.5'), 'bepusdt_round_off')
  assert.equal(rule('10', '9.499999'), 'bepusdt_differs')
  assert.equal(rule('10', '10.5'), 'bepusdt_differs')
  assert.equal(rule('10.1', '9.8'), 'bepusdt_differs')
  assert.equal(by('10', '10', { directCall: false }).bepusdt.answer, 'refuses')
})

test('TokenPay and BTCPay name the setting that would accept the payment', () => {
  assert.deepEqual([by('100', '99').tokenpay.rule, by('100', '99').tokenpay.values.difference], ['tokenpay_short', '1'])
  assert.equal(by('100', '102').tokenpay.rule, 'tokenpay_more')
  assert.equal(by('100', '99').btcpay.answer, 'open')
  assert.equal(by('100', '99').btcpay.values.tolerance, '1')
  assert.equal(by('30', '29').btcpay.values.tolerance, '3.34')
  assert.equal(by('100', '101').btcpay.answer, 'accepts')
})

test('one real transfer', async () => {
  const { fetch, nodes, asked } = node()
  const payment = await readPayment(` 0x${transactions.single.toUpperCase()} `, { fetch, nodes })
  assert.equal(payment.status, 'final')
  assert.equal(payment.directCall, true)
  assert.equal(payment.transfers.length, 1)
  assert.equal(payment.transfers[0].amount, '97.5')
  assert.equal(payment.transfers[0].frozen, false)
  assert.match(payment.transfers[0].to, /^T[1-9A-HJ-NP-Za-km-z]{33}$/)
  assert.ok(asked.every(({ url }) => url.startsWith(nodes[0])))
  const page = describe(payment, '98.5')
  assert.equal(page.title, 'Short by 1 USDT')
  assert.equal(page.gateways.length, 4)
  assert.equal(describe(payment, '').title, '97.5 USDT arrived')
  assert.equal(describe(payment, '1,5').title, 'Check the order amount')
})

test('the order amount never leaves', async () => {
  const { fetch, nodes, asked } = node()
  describe(await readPayment(transactions.single, { fetch, nodes }), '98.512345')
  assert.ok(asked.length > 0 && asked.every(({ url, body }) => !`${url}${body}`.includes('98.5')))
})

test('several transfers in one transaction are shown one by one', async () => {
  const payment = await readPayment(transactions.several, node())
  assert.deepEqual(payment.transfers.map(({ amount }) => amount), ['1.5', '1768.2607'])
  const page = describe(payment, '1768.2607')
  assert.equal(page.title, '2 USDT transfers in one transaction')
  assert.equal(page.gateways.length, 0)
  assert.match(page.rows[1][1], /Arrived in full/)
})

test('failed, TRX and another token are no USDT payment', async () => {
  const failed = await readPayment(transactions.failed, node())
  assert.deepEqual([failed.status, failed.failure, failed.transfers], ['failed', 'OUT_OF_ENERGY', []])
  assert.equal((await readPayment(transactions.trx, node())).otherToken, 'TRX')
  const other = await readPayment(transactions.single, node((path, answer) => {
    for (const log of answer.log ?? []) log.address = '1'.repeat(40)
    return answer
  }))
  assert.equal(other.status, 'no_usdt')
  assert.match(other.otherToken, /^T/)
  assert.match(describe(other, '98.5').lines[0], /another token/)
})

test('not final, frozen and unread freeze are said', async () => {
  const early = await readPayment(transactions.single, node((path, answer) => path === SOLID ? {} : path === HEAD ? structuredClone(answers[`${SOLID} ${transactions.single}`]) : answer))
  assert.equal(early.status, 'not_final')
  assert.equal(describe(early, '98.5').lines[0], texts.en.notFinal)
  assert.equal(describe(early, '98.5').gateways.length, 0)
  const freeze = (value) => (path, answer) => path.endsWith('triggerconstantcontract') ? value : answer
  const frozen = await readPayment(transactions.single, node(freeze({ result: { result: true }, constant_result: ['1'.padStart(64, '0')] })))
  assert.equal(frozen.transfers[0].frozen, true)
  assert.ok(describe(frozen, '97.5').lines.includes(texts.en.frozen))
  const unread = await readPayment(transactions.single, node(freeze(undefined)))
  assert.equal(unread.transfers[0].frozen, null)
  assert.ok(describe(unread, '97.5').lines.includes(texts.en.frozenUnknown))
})

test('an unknown ID and a silent node are different answers', async () => {
  const unknown = '0'.repeat(63) + '1'
  assert.equal((await readPayment(unknown, node())).status, 'not_found')
  assert.equal((await readPayment(unknown, node(() => undefined))).status, 'node_silent')
  assert.equal((await readPayment(unknown, node((path, answer, host) => host.startsWith('one') ? undefined : answer))).status, 'node_silent')
  assert.equal((await readPayment(unknown, node(() => ({ Error: 'busy' })))).status, 'node_silent')
  assert.equal((await readPayment(transactions.single, node((path, answer, host) => host.startsWith('one') ? undefined : answer))).status, 'final')
  assert.equal((await readPayment('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', node())).status, 'bad_id')
})

test('both languages have every text, and none says that an order is paid', () => {
  const shape = (value) => value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)])) : typeof value
  assert.deepEqual(shape(texts.zh), shape(texts.en))
  const pairs = [['100', '100'], ['100', '99.996'], ['100', '100.001'], ['100', '99'], ['100', '101'], ['1.23', '1.239'], ['88.5', '88.45']]
  for (const lang of ['en', 'zh']) {
    for (const [order, amount] of pairs) {
      for (const directCall of [true, false]) {
        const page = describe({ status: 'final', directCall, blockTime: 1, transfers: [{ from: 'a', to: 'b', amount, frozen: false }] }, order, lang)
        const words = JSON.stringify(page)
        assert.doesNotMatch(words, /undefined|null|\[object/)
        assert.equal(page.gateways.length, 4)
        assert.doesNotMatch(words, /(?<!Whether the )order is paid|订单已付清|订单已支付/)
        assert.ok(page.lines.includes(texts[lang].notPaid))
      }
    }
    for (const status of ['no_id', 'bad_id', 'not_found', 'node_silent']) assert.ok(describe({ status }, '', lang).title)
  }
})
