// The words of the payment check, English and Chinese. No page code here.
import { compareAmounts, formatUsdt, gatewayRules, parseUsdt } from './payment.mjs'

const MAX_TRANSFERS = 20

const en = {
  title: 'Did a USDT payment arrive?',
  heading: ['Check a USDT payment', 'on TRON (TRC-20)'],
  lead: 'See what arrived, and if it is less than the order.',
  switchView: 'Not sent yet? Check a transfer before you send it',
  txLabel: 'Transaction ID',
  txPlaceholder: '64 letters and digits',
  amountLabel: 'Order amount in USDT (optional)',
  button: 'Check the payment',
  privacy: 'The transaction ID goes only to public TRON nodes, which are also asked if its receiver is frozen. The order amount stays in your browser.',
  resultLabel: 'Payment check',
  start: 'Enter the transaction ID. No ID? Leave it empty and press the button.',
  reading: 'Reading TRON nodes…',
  footer: 'Made by Tronergy, which sells TRON energy. This tool cannot send money.',
  crashed: ['Check failed', 'Try again in a minute.'],
  bad_amount: ['Check the order amount', 'Write it like 25.50, with at most 6 decimals.'],
  no_id: ['No ID, no payment on chain', 'If buyer and receiver use the same exchange, it can move the money inside its own books. Then there is no transaction on TRON, and no gateway can see it.', 'Look in the exchange account that owns the receiving address. If the money is there, complete the order by hand. A screenshot is no proof.', 'If the buyer paid from a wallet, ask for the transaction ID.'],
  bad_id: ['This is not a transaction ID', 'It has 64 characters: digits and the letters a to f. An address starts with T and does not work here.'],
  not_found: ['No node knows this ID', 'Compare it with the ID in the sending wallet or exchange. A new transaction can take a minute to appear. Until then, treat nothing as received.'],
  node_silent: ['The nodes gave no answer', 'So nothing is known about this payment. Try again in a minute.'],
  failed: (code) => ['Failed: no USDT arrived', `The transaction is on chain but ended with ${code}. The USDT stayed with the sender.`],
  no_usdt: (token) => ['No USDT arrived', token === 'TRX' ? 'This transaction sent TRX, not USDT.' : token === 'TRC-10' ? 'This transaction sent a TRC-10 token, not USDT.' : token ? `It moved another token, contract ${token}. Real USDT has the contract TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t.` : 'The transaction succeeded but moved no USDT.'],
  arrived: (amount) => `${amount} USDT arrived`,
  full: 'Arrived in full',
  short: (difference) => `Short by ${difference} USDT`,
  more: (difference) => `More by ${difference} USDT`,
  several: (count) => `${count} USDT transfers in one transaction`,
  severalHint: 'Only the one to your address counts. The others can be fees or payments to other people.',
  severalMore: (count) => `${count} more are not shown.`,
  notFinal: 'Not final yet: the block can still be replaced. Check again in a minute.',
  frozen: 'Tether has frozen the receiver. This USDT cannot be moved.',
  frozenUnknown: 'It could not be read if the receiver is frozen.',
  cause: {
    withdrawal_fee: 'Likely cause: a withdrawal fee. Some exchanges charge exactly this much for TRC-20 and take it from the amount.',
    decimals_dropped: 'Likely cause: the buyer left out the last decimals of the amount.',
    unknown: 'Cause unknown. The numbers alone do not show it.',
  },
  rows: { order: 'Order', received: 'Arrived', receiver: 'Receiver', from: 'Sender', time: 'Time (UTC)' },
  notPaid: 'This is what the chain shows. Whether the order is paid is your decision: compare the receiver with your address, and use each ID for one order only.',
  gatewaysTitle: 'What your gateway does',
  gatewaysHint: 'By amount only, from the code of the named version. Address and time must fit too.',
  answers: { accepts: 'Accepts', refuses: 'Refuses', setting: 'Depends on settings', open: 'Leaves it open' },
  ruleLink: 'Rule, code',
  manualLink: 'By hand, code',
  rules: {
    full: () => 'The amounts are equal.',
    epusdt_rounds: ({ decimals }) => `Rounded to ${decimals} decimals both amounts are equal. system.amount_precision decides (default 2).`,
    epusdt_differs: () => 'It needs the same amount after rounding. There is no tolerance.',
    bepusdt_contract: () => 'Another contract moved this USDT. BEpusdt reads only direct USDT transfers and GasFree, so it does not see this one.',
    bepusdt_round_off: () => 'Refuses by default. The match mode round_off accepts it, but other payments near this amount too.',
    bepusdt_has_prefix: () => 'Refuses by default. The match mode has_prefix accepts it.',
    bepusdt_both: () => 'Refuses by default. The match modes has_prefix and round_off accept it.',
    bepusdt_differs: () => 'No match mode accepts this difference.',
    tokenpay_short: ({ difference }) => `Refuses by default. With dynamic addresses and AmountMove it accepts, if the first USDT value is ${difference} or more.`,
    tokenpay_more: ({ difference }) => `Refuses by default. With dynamic addresses and AmountMove it accepts, if the second USDT value is ${difference} or more.`,
    btcpay_short: ({ tolerance }) => `Records a partial payment and waits for the rest. A store tolerance of ${tolerance}% or more accepts it (default 0).`,
    btcpay_more: () => 'Accepts it and marks the invoice as paid over.',
  },
  manual: {
    epusdt_can: () => 'By hand: mark the order as paid with this ID. epusdt checks the chain again.',
    epusdt_cannot: () => 'By hand: not possible, "mark as paid" compares the amount too. Deliver in the shop itself and note the ID.',
    bepusdt: () => 'By hand: 补单 in the order list. It does not check the chain, and a cancelled order cannot be completed.',
    tokenpay: () => 'By hand: 补单 in the admin page (off by default), only after the order expired. It does not check the chain.',
    btcpay: () => 'By hand: mark the invoice as settled. BTCPay does not check the chain for that.',
  },
}

const zh = {
  title: 'USDT 付款到账了吗？',
  heading: ['查一笔 USDT 付款', '波场 TRC-20'],
  lead: '看链上实际到账多少，是否少于订单金额。',
  switchView: '还没转账？先检查再发送（英文）',
  txLabel: '交易哈希（TxID）',
  txPlaceholder: '64 位字母和数字',
  amountLabel: '订单金额 USDT（可不填）',
  button: '查询付款',
  privacy: '交易哈希只发给公共波场节点，并向节点查询收款地址是否被冻结。订单金额只留在你的浏览器里。',
  resultLabel: '查询结果',
  start: '请填写交易哈希。没有哈希？留空，直接点按钮。',
  reading: '正在读取波场节点…',
  footer: '由 Tronergy 制作，我们出售波场能量。本工具不能转账。',
  crashed: ['查询失败', '请过一分钟再试。'],
  bad_amount: ['订单金额写法不对', '请写成 25.50 这样，最多 6 位小数。'],
  no_id: ['没有哈希，链上就没有这笔付款', '付款人和收款地址在同一家交易所时，交易所可能只在内部记账。链上没有交易，任何网关都看不到。', '请登录收款地址所属的交易所账户核对。钱确实到了，再人工完成订单。截图不能当证明。', '如果客户是用钱包付款的，请向客户要交易哈希。'],
  bad_id: ['这不是交易哈希', '哈希有 64 个字符，只含数字和字母 a 到 f。T 开头的是地址，不能在这里查。'],
  not_found: ['节点都查不到这个哈希', '请和付款钱包或交易所里的哈希核对。新交易可能要一分钟才出现。查到之前，不要当作已到账。'],
  node_silent: ['节点没有回应', '所以现在无法判断这笔付款。请过一分钟再试。'],
  failed: (code) => ['交易失败，USDT 没有到账', `交易已上链，但结果是 ${code}。USDT 仍在付款人那里。`],
  no_usdt: (token) => ['没有 USDT 到账', token === 'TRX' ? '这笔交易转的是 TRX，不是 USDT。' : token === 'TRC-10' ? '这笔交易转的是 TRC-10 代币，不是 USDT。' : token ? `这笔交易转的是另一种代币，合约 ${token}。真 USDT 的合约是 TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t。` : '交易成功，但没有转移 USDT。'],
  arrived: (amount) => `到账 ${amount} USDT`,
  full: '足额到账',
  short: (difference) => `少了 ${difference} USDT`,
  more: (difference) => `多了 ${difference} USDT`,
  several: (count) => `一笔交易里有 ${count} 笔 USDT 转账`,
  severalHint: '只看转到你地址的那一笔。其他的可能是手续费，或是付给别人的。',
  severalMore: (count) => `还有 ${count} 笔没有显示。`,
  notFinal: '还没有最终确认，区块仍可能被替换。请过一分钟再查。',
  frozen: 'Tether 已冻结收款地址，这笔 USDT 转不出去。',
  frozenUnknown: '没能读到收款地址是否被冻结。',
  cause: {
    withdrawal_fee: '可能原因：提币手续费。有些交易所的 TRC-20 手续费正好是这个数，并从提币金额里扣。',
    decimals_dropped: '可能原因：客户付款时漏了金额最后的小数。',
    unknown: '原因不明，只看数字判断不出来。',
  },
  rows: { order: '订单金额', received: '实际到账', receiver: '收款地址', from: '付款地址', time: '时间（UTC）' },
  notPaid: '以上只是链上的事实。订单算不算付清由你决定：请核对收款地址是不是你的，同一个哈希只能用于一个订单。',
  gatewaysTitle: '你的网关会怎么处理',
  gatewaysHint: '只按金额判断，依据是所列版本的代码。地址和时间也必须符合。',
  answers: { accepts: '接受', refuses: '不接受', setting: '看设置', open: '等待补足' },
  ruleLink: '代码里的规则',
  manualLink: '人工处理的代码',
  rules: {
    full: () => '金额一致。',
    epusdt_rounds: ({ decimals }) => `四舍五入到 ${decimals} 位小数后金额一致。由 system.amount_precision 决定（默认 2）。`,
    epusdt_differs: () => '四舍五入后金额必须一致，没有误差设置。',
    bepusdt_contract: () => '这笔 USDT 是由另一个合约转出的。BEpusdt 只读取直接的 USDT 转账和 GasFree，所以看不到它。',
    bepusdt_round_off: () => '默认不接受。“修约匹配”会接受，但金额相近的其他付款也会被接受。',
    bepusdt_has_prefix: () => '默认不接受。“前缀匹配”会接受。',
    bepusdt_both: () => '默认不接受。“前缀匹配”和“修约匹配”都会接受。',
    bepusdt_differs: () => '三种匹配模式都不接受这个差额。',
    tokenpay_short: ({ difference }) => `默认不接受。使用动态地址并开启 AmountMove，且 USDT 的第一个值不小于 ${difference} 时接受。`,
    tokenpay_more: ({ difference }) => `默认不接受。使用动态地址并开启 AmountMove，且 USDT 的第二个值不小于 ${difference} 时接受。`,
    btcpay_short: ({ tolerance }) => `记为部分付款，等待补足。商店容差设为 ${tolerance}% 或更高时接受（默认 0）。`,
    btcpay_more: () => '接受，并把账单标为多付。',
  },
  manual: {
    epusdt_can: () => '人工：用这个哈希补单，epusdt 会再核对链上数据。',
    epusdt_cannot: () => '人工：补不了，补单也会核对金额。请在商城后台直接发货，并记下哈希。',
    bepusdt: () => '人工：在订单列表点“补单”。它不核对链上数据，已取消的订单不能补。',
    tokenpay: () => '人工：订单过期后，在后台管理页（默认关闭）点“补单”。它不核对链上数据。',
    btcpay: () => '人工：把账单标为已结算（settled）。BTCPay 这时不核对链上数据。',
  },
}

export const texts = { en, zh }

/** What the page shows: { title, lines, rows, gateways }. payment is an answer of readPayment, or { status: 'no_id' }. */
export function describe(payment, order, lang = 'en') {
  const t = texts[lang]
  const page = ([title, ...lines]) => ({ title, lines, rows: [], gateways: [] })
  if (order && !parseUsdt(order)) return page(t.bad_amount)
  if (payment.status === 'failed') return page(t.failed(payment.failure))
  if (payment.status === 'no_usdt') return page(t.no_usdt(payment.otherToken))
  if (payment.status !== 'final' && payment.status !== 'not_final') return page(t[payment.status])

  const final = payment.status === 'final'
  const { transfers } = payment
  const time = payment.blockTime ? [[t.rows.time, new Date(payment.blockTime).toISOString().slice(0, 16).replace('T', ' ')]] : []
  const compare = (amount) => {
    const { result, difference, cause } = compareAmounts(order, amount)
    return { title: result === 'full' ? t.full : t[result](difference), cause: cause && t.cause[cause] }
  }
  const freeze = transfers.some((transfer) => transfer.frozen) ? [t.frozen] : transfers.some((transfer) => transfer.frozen === null) ? [t.frozenUnknown] : []
  const lines = [...(final ? [] : [t.notFinal]), ...freeze]

  if (transfers.length > 1) {
    return {
      title: t.several(transfers.length),
      lines: [...lines, t.severalHint, ...(transfers.length > MAX_TRANSFERS ? [t.severalMore(transfers.length - MAX_TRANSFERS)] : []), t.notPaid],
      rows: [
        ...transfers.slice(0, MAX_TRANSFERS).map(({ to, amount, frozen }) => [to, [`${amount} USDT`, order && compare(amount).title, frozen && t.frozen].filter(Boolean).join(' · ')]),
        ...time,
      ],
      gateways: [],
    }
  }

  const [{ from, to, amount }] = transfers
  const compared = order ? compare(amount) : null
  const rows = [
    ...(order ? [[t.rows.order, `${formatUsdt(parseUsdt(order))} USDT`]] : []),
    [t.rows.received, `${amount} USDT`], [t.rows.receiver, to], [t.rows.from, from], ...time,
  ]
  const gateways = order && final && parseUsdt(amount) ? gatewayRules(order, amount, payment).map((gateway) => ({
    name: `${gateway.name} ${gateway.version}`,
    answer: t.answers[gateway.answer],
    lines: [t.rules[gateway.rule](gateway.values), t.manual[gateway.manual](gateway.values)],
    links: [[t.ruleLink, gateway.ruleUrl], [t.manualLink, gateway.manualUrl]],
  })) : []
  return { title: compared?.title ?? t.arrived(amount), lines: [...lines, ...(compared?.cause ? [compared.cause] : []), t.notPaid], rows, gateways }
}
