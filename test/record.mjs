// Saves real node answers for the tests: node test/record.mjs
import { writeFileSync } from 'node:fs'
import { readPayment } from '../payment.mjs'

const transactions = {
  single: '9e5dfd296f263d0868180c347d91fa054d84d2e8b26d674a71355f638d3cf81a',
  several: '97e46c0874c7f2bf379415eb6567a909d49c762ce062e088d625f790191f6016',
  failed: '5a801d8d6967834569c5ffd26c9586062e2590e1a91e37083492e1f494fe8fad',
  trx: '4e40fc567a1b1df398738ff54f365511c7c3e0ec55ef6855314dc4fc6e854b82',
}
const answers = {}
for (const txid of Object.values(transactions)) {
  await readPayment(txid, {
    nodes: ['https://tron-rpc.publicnode.com'],
    fetch: async (url, init) => {
      const response = await fetch(url, init)
      const body = await response.json()
      delete body.signature
      const { value, parameter } = JSON.parse(init.body)
      answers[`${new URL(url).pathname} ${value ?? parameter}`] = body
      return { ok: response.ok, status: response.status, json: async () => body }
    },
  })
}
writeFileSync(new URL('./answers.json', import.meta.url), `${JSON.stringify({ transactions, answers }, null, 1)}\n`)
