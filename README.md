# Check a USDT (TRC-20) transfer before you sign it

**[Open the checker](https://tronergy.github.io/usdt-transfer-check/)**

Write the sender, the receiver and the amount. The page reads public TRON nodes and shows if the addresses are valid, if the sender holds enough USDT and TRX, how much energy this exact transfer needs, and what it burns.

It runs in your browser. It asks for no key, connects no wallet and cannot send anything. The nodes see the addresses that you check.

The same check for coding assistants, as a skill: `npx skills add Tronergy/agent-skills`. Source: https://github.com/Tronergy/agent-skills

Made by Tronergy, which sells TRON energy. If the transfer needs energy, the page shows our live price and a link to order. Other sellers have other prices.

It also warns if Tether has frozen the sender or the receiver: USDT sent to a frozen address is stuck.

## For shop owners: did the payment arrive, and is it short?

**[Check a payment](https://tronergy.github.io/usdt-transfer-check/#payment)** · **[查询付款是否到账、是否少付](https://tronergy.github.io/usdt-transfer-check/#payment&lang=zh)**

Enter the transaction ID and, if you like, the amount of the order. You see what arrived, how much is missing, a likely cause if the numbers support one, and what epusdt, BEpusdt, TokenPay and the BTCPay USDt plugin do with this amount. Each rule links to the line in their code.

Link to a check from your shop or your support answers:

```
https://tronergy.github.io/usdt-transfer-check/#tx=TRANSACTION_ID&amount=100.50&lang=en
```

`amount` and `lang` (`en` or `zh`) are optional. Opening the link starts the check. Web servers do not get the part after `#`. The transaction ID goes only to public TRON nodes, which are also asked if its receiver is frozen. The order amount stays in the browser.

The page shows what the chain says. It never says that an order is paid: compare the receiver with your address, and use each ID for one order only.

The same check in your code: copy [payment.mjs](payment.mjs). One file, no dependencies, MIT, for Node.js 22 and browsers.

```js
import { readPayment, compareAmounts, gatewayRules } from './payment.mjs'

const payment = await readPayment('9e5dfd296f263d0868180c347d91fa054d84d2e8b26d674a71355f638d3cf81a')
if (payment.status === 'final' && payment.transfers.length === 1) {
  const [{ to, amount }] = payment.transfers      // amount: '97.5'
  console.log(to, compareAmounts('98.5', amount)) // { result: 'short', difference: '1', cause: 'withdrawal_fee' }
  console.log(gatewayRules('98.5', amount, payment))
}
```

`final` rests on the answer of one node. To credit money without a person, use [tron-tx-verdict](https://github.com/Tronergy/tron-tx-verdict), which asks several nodes and checks the receiver.

Gateway versions read on 31 December 2026: epusdt v2.1.10, BEpusdt v1.24.4, TokenPay v1.2.0, BTCPay USDt plugin 0.7.11. Tests: `node --test test/payment.test.mjs`.

To host your own copy, put these files on any static host. MIT licence for the code, SIL Open Font License for the fonts.
